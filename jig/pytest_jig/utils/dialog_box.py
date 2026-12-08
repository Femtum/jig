# Copyright (c) 2024 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
from __future__ import annotations

import base64
import json
from abc import ABC, abstractmethod
from ast import literal_eval
from collections.abc import Mapping, Sequence
from copy import deepcopy
from dataclasses import dataclass
from enum import Enum
from typing import Any, Final
from uuid import uuid4

from jig.pytest_jig.utils.exception import ImageError, WidgetInfoError
from jig.pytest_jig.utils.form_fields import FormAnswerError, FormField, PhotoField
from jig.pytest_jig.utils.photo_store import (
    Photo,
    PhotoError,
    close_capture,
    find_photo,
    new_capture_token,
    open_capture,
)


class WidgetType(Enum):
    """Dialog box widget type."""

    BASE = "base"
    TEXT_INPUT = "textinput"
    NUMERIC_INPUT = "numericinput"
    RADIOBUTTON = "radiobutton"
    CHECKBOX = "checkbox"
    STEP = "step"
    MULTISTEP = "multistep"
    FORM = "form"
    PHOTO = "photo"


class IWidget(ABC):
    """Dialog box widget interface."""

    def __init__(self, widget_type: WidgetType) -> None:
        self.type: Final[str] = widget_type.value
        self.info: dict = {}

    @abstractmethod
    def convert_data(self, input_data: str | None) -> Any | None:  # noqa: ANN401
        """Get the widget data in the correct format.

        Args:
            input_data (str | None): input string or nothing.

        Returns:
            Any: Widget data in the correct format
        """
        raise NotImplementedError

    def to_dict(self) -> dict:
        """Convert the widget to the dictionary stored in the run document.

        Only `type` and `info` reach the panel; a widget may keep other
        attributes for its own use without them being serialised.

        Returns:
            dict: Widget dictionary
        """
        return {"type": self.type, "info": deepcopy(self.info)}


class BaseWidget(IWidget):
    """Widget info interface."""

    def __init__(
        self,
        widget_type: WidgetType = WidgetType.BASE,
    ) -> None:
        super().__init__(widget_type)

    def convert_data(self, input_data: str | None = None) -> bool:  # noqa: ARG002
        """Get base widget data, i.e. None.

        Args:
            input_data (str): input string

        Returns:
            bool: True if confirm button is pressed
        """
        return True


class TextInputWidget(IWidget):
    """Text input widget."""

    def __init__(self) -> None:
        """Initialize the TextInputWidget."""
        super().__init__(WidgetType.TEXT_INPUT)

    def convert_data(self, input_data: str) -> str:
        """Get the text input data in the string format.

        Args:
            input_data (str): input string

        Returns:
            str: Text input string data
        """
        return input_data


class NumericInputWidget(IWidget):
    """Numeric input widget."""

    def __init__(self) -> None:
        """Initialize the NumericInputWidget."""
        super().__init__(WidgetType.NUMERIC_INPUT)

    def convert_data(self, input_data: str) -> float | None:
        """Get the numeric widget data in the correct format.

        Args:
            input_data (str): input string

        Returns:
            float | None: Numeric data or None if the input is not a number
        """
        try:
            return float(input_data)
        except ValueError:
            return None


class RadiobuttonWidget(IWidget):
    """Radiobutton widget."""

    def __init__(self, fields: list[str]) -> None:
        """Initialize the RadiobuttonWidget.

        Args:
            fields (list[str]): Radiobutton fields.

        Raises:
            ValueError: If the fields list is empty.
        """
        super().__init__(WidgetType.RADIOBUTTON)
        if not fields:
            msg = "RadiobuttonWidget must have at least one field"
            raise ValueError(msg)
        if len(fields) != len(set(fields)):
            msg = "RadiobuttonWidget fields must be unique"
            raise ValueError(msg)
        self.info["fields"] = fields

    def convert_data(self, input_data: str) -> str:
        """Get the radiobutton widget data in the correct format.

        Args:
            input_data (str): input string

        Returns:
            str: Radiobutton string data
        """
        return input_data


class CheckboxWidget(IWidget):
    """Checkbox widget."""

    def __init__(self, fields: list[str]) -> None:
        """Initialize the CheckboxWidget.

        Args:
            fields (list[str]): Checkbox fields.

        Raises:
            ValueError: If the fields list is empty.
        """
        super().__init__(WidgetType.CHECKBOX)
        if not fields:
            msg = "Checkbox must have at least one field"
            raise ValueError(msg)
        if len(fields) != len(set(fields)):
            msg = "CheckboxWidget fields must be unique"
            raise ValueError(msg)
        self.info["fields"] = fields

    def convert_data(self, input_data: str) -> list[str] | None:
        """Get the checkbox widget data in the correct format.

        Args:
            input_data (str): input string

        Returns:
            (list[str] | None): Checkbox string data or None if the input is not a list
        """
        try:
            return literal_eval(input_data)
        except ValueError:
            return None


class StepWidget(IWidget):
    """Step widget.

    Args:
        title (str): Step title
        text (str | None): Step text
        image (ImageComponent | None): Step image
        html (HTMLComponent | None): Step html

    Raises:
        WidgetInfoError: If the text or widget are not provided.
    """

    def __init__(
        self,
        title: str,
        text: str | None,
        image: ImageComponent | None = None,
        html: HTMLComponent | None = None,
    ) -> None:
        super().__init__(WidgetType.STEP)
        if text is None and image is None and html is None:
            msg = "Text, image and html must be provided"
            raise WidgetInfoError(msg)
        self.info["title"] = title
        if isinstance(text, str):
            self.info["text"] = text
        if isinstance(image, ImageComponent):
            self.info["image"] = image.__dict__
        if isinstance(html, HTMLComponent):
            self.info["html"] = html.__dict__

    def convert_data(self, input_data: str) -> bool:  # noqa: ARG002
        """Get the step widget data in the correct format.

        Args:
            input_data (str): input string

        Returns:
            bool: True if confirm button is pressed
        """
        return True


class MultistepWidget(IWidget):
    """Multistep widget."""

    def __init__(self, steps: list[StepWidget]) -> None:
        """Initialize the MultistepWidget.

        Args:
            steps (list[StepWidget]): A list with info about the steps.

        Raises:
            ValueError: If the provided list of steps is empty.
        """
        super().__init__(WidgetType.MULTISTEP)
        if not steps:
            msg = "MultistepWidget must have at least one step"
            raise ValueError(msg)
        title_set = set()
        self.info["steps"] = []
        for step in steps:
            title = step.info["title"]
            if title in title_set:
                msg = "MultistepWidget must have unique step titles"
                raise ValueError(msg)
            title_set.add(title)
            self.info["steps"].append(step.__dict__)

    def convert_data(self, input_data: str) -> bool:  # noqa: ARG002
        """Get the multistep widget data in the correct format.

        Args:
            input_data (str): input string

        Returns:
            bool: True if confirm button is pressed
        """
        return True


class FormWidget(IWidget):
    """Several fields answered in one dialog, each prefilled with its default.

    The answer is a dictionary keyed by field name, with each value converted
    by the field that declared it: a float for a `NumberField`, a string for a
    `TextField` or `ChoiceField`, a bool for a `BooleanField`, the stored
    photos for a `PhotoField`. Each photo field gets its own capture token,
    so a phone can send photos to it while the form is open.

    Args:
        fields (Sequence[FormField]): the fields, in the order they are shown.

    Raises:
        ValueError: If no field is given or two fields share a name.
    """

    def __init__(self, fields: Sequence[FormField]) -> None:
        super().__init__(WidgetType.FORM)
        if not fields:
            msg = "FormWidget must have at least one field"
            raise ValueError(msg)
        names = [form_field.name for form_field in fields]
        if len(names) != len(set(names)):
            msg = "FormWidget field names must be unique"
            raise ValueError(msg)
        self.fields: tuple[FormField, ...] = tuple(fields)
        self.capture_tokens: dict[str, str] = {}
        self.info["fields"] = []
        for form_field in fields:
            described = form_field.to_dict()
            if isinstance(form_field, PhotoField):
                token = new_capture_token()
                open_capture(token)
                self.capture_tokens[form_field.name] = token
                described["capture_token"] = token
            self.info["fields"].append(described)

    def convert_data(
        self,
        input_data: str | Mapping[str, Any] | None,
    ) -> dict[str, Any]:
        """Get the form answer, one converted value per field.

        Args:
            input_data (str | Mapping[str, Any] | None): the answer as the
                panel sent it, a JSON object or its serialised form.

        Returns:
            dict[str, Any]: the value of every field, keyed by field name.

        Raises:
            FormAnswerError: If the answer is not a JSON object, or a field
                refuses the value it was given.
        """
        answers = _form_answers(input_data)
        for token in self.capture_tokens.values():
            close_capture(token)
        return {
            form_field.name: form_field.convert(answers.get(form_field.name))
            for form_field in self.fields
        }


class PhotoWidget(IWidget):
    """Photos the operator takes, or picks, as evidence of a step.

    On a phone the panel opens the rear camera; on a desktop, a file chooser.
    Each photo is uploaded as soon as it is taken, so the answer is the list of
    stored photos, each with its path and SHA-256. Record them on the case with
    `set_case_artifact` so the report keeps them.

    Args:
        min_photos (int): photos required before the dialog can be answered.
        max_photos (int): photos accepted at most.

    Raises:
        ValueError: If the bounds are not 0 <= min_photos <= max_photos
            with max_photos >= 1.
    """

    def __init__(self, min_photos: int = 1, max_photos: int = 10) -> None:
        super().__init__(WidgetType.PHOTO)
        if min_photos < 0 or max_photos < 1 or min_photos > max_photos:
            msg = "PhotoWidget needs 0 <= min_photos <= max_photos and max_photos >= 1"
            raise ValueError(msg)
        self.min_photos = min_photos
        self.max_photos = max_photos
        self.info["min_photos"] = min_photos
        self.info["max_photos"] = max_photos
        # A phone scanning the dialog's QR code uploads under this token,
        # accepted until the dialog is answered.
        self.capture_token = new_capture_token()
        self.info["capture_token"] = self.capture_token
        open_capture(self.capture_token)

    def convert_data(self, input_data: str | list | None) -> list[Photo]:
        """Resolve the photo ids the panel sent into the stored photos.

        Args:
            input_data (str | list | None): a JSON list of photo ids, or the
                list itself.

        Returns:
            list[Photo]: the photos, in the order the operator took them.

        Raises:
            PhotoError: If the answer is not a list of stored photo ids, or
                holds fewer or more photos than the widget allows.
        """
        if input_data is None or input_data == "":
            photo_ids: list = []
        elif isinstance(input_data, list):
            photo_ids = input_data
        else:
            try:
                photo_ids = json.loads(input_data)
            except json.JSONDecodeError as error:
                msg = f"A photo answer must be a JSON list of ids, got {input_data!r}"
                raise PhotoError(msg) from error
        if not isinstance(photo_ids, list):
            msg = f"A photo answer must be a JSON list of ids, got {input_data!r}"
            raise PhotoError(msg)
        close_capture(self.capture_token)
        if not self.min_photos <= len(photo_ids) <= self.max_photos:
            msg = (
                f"Expected {self.min_photos} to {self.max_photos} photos, "
                f"got {len(photo_ids)}"
            )
            raise PhotoError(msg)
        return [find_photo(photo_id) for photo_id in photo_ids]


def _form_answers(input_data: str | Mapping[str, Any] | None) -> dict[str, Any]:
    if input_data is None or input_data == "":
        return {}
    if isinstance(input_data, Mapping):
        return dict(input_data)
    try:
        parsed = json.loads(input_data)
    except json.JSONDecodeError as error:
        msg = f"A form answer must be a JSON object, got {input_data!r}"
        raise FormAnswerError(msg) from error
    if not isinstance(parsed, dict):
        msg = f"A form answer must be a JSON object, got {input_data!r}"
        raise FormAnswerError(msg)
    return parsed


class ImageComponent:
    """Image component."""

    def __init__(
        self,
        address: str,
        width: int = 100,
        border: int = 0,
    ) -> None:
        """Initialize the image component.

        Args:
            address (str): image address
            width (int): image width
            border (int): image border

        Raises:
            ImageError: If both address and base64data are specified
        """
        if width < 1:
            msg = "Width must be positive"
            raise WidgetInfoError(msg)

        if border < 0:
            msg = "Border must be non-negative"
            raise WidgetInfoError(msg)

        try:
            with open(address, "rb") as file:  # noqa: PTH123
                file_data = file.read()
        except FileNotFoundError as exc:
            msg = "The image address is invalid"
            raise ImageError(msg) from exc
        self.address = address
        self.width = width
        self.border = border
        self.base64 = base64.b64encode(file_data).decode("utf-8")

    def to_dict(self) -> dict:
        """Convert ImageComponent to dictionary.

        Returns:
            dict: ImageComponent dictionary
        """
        return {
            "address": self.address,
            "width": self.width,
            "base64": self.base64,
            "border": self.border,
        }


class HTMLComponent:
    """HTML component."""

    def __init__(
        self,
        html: str,
        width: int = 100,
        border: int = 0,
        is_raw_html: bool = True,
    ) -> None:
        """Initialize the HTML component.

        Args:
            html (str): html string or URL
            width (int): html component width
            border (int): html component border
            is_raw_html (bool): True if the html code is raw, else False
        """
        if width < 1:
            msg = "Width must be positive"
            raise WidgetInfoError(msg)

        if border < 0:
            msg = "Border must be non-negative"
            raise WidgetInfoError(msg)

        self.code_or_url = html
        self.width = width
        self.border = border
        self.is_raw_html = is_raw_html

    def to_dict(self) -> dict:
        """Convert HtmlComponent to dictionary.

        Returns:
            dict: HtmlComponent dictionary.
        """
        return {
            "code_or_url": self.code_or_url,
            "width": self.width,
            "border": self.border,
            "is_raw_html": self.is_raw_html,
        }


@dataclass
class DialogBox:
    """Dialog box data.

    Args:
        dialog_text (str): dialog text
        title_bar (str | None): title bar
        widget (IWidget | None): widget info
        image (ImageComponent | None): image
        font_size (int): font size
        pass_fail (bool): enable pass/fail buttons instead of confirm button
        button_text (list | None): user text for buttons
    """

    def __init__(  # noqa: PLR0913
        self,
        dialog_text: str,
        title_bar: str | None = None,
        widget: IWidget | None = None,
        image: ImageComponent | None = None,
        html: HTMLComponent | None = None,
        font_size: int = 14,
        pass_fail: bool = False,
        button_text: list | None = None,
    ) -> None:
        self.widget: IWidget = BaseWidget() if widget is None else widget
        self.image: ImageComponent | None = image
        self.html: HTMLComponent | None = html
        self.dialog_text: str = dialog_text
        self.title_bar: str | None = title_bar
        self.visible: bool = True
        self.id = str(uuid4())
        self.font_size = font_size
        self.pass_fail: bool = pass_fail
        self.button_text: list = button_text

        if font_size < 1:
            msg = "The 'font_size' argument cannot be less than 1"
            raise ValueError(msg)

    def to_dict(self) -> dict:
        """Convert DialogBox to dictionary.

        Returns:
            dict: DialogBox dictionary.
        """
        dbx_dict = deepcopy(self.__dict__)
        dbx_dict["widget"] = self.widget.to_dict()
        if self.image:
            dbx_dict["image"] = deepcopy(self.image.__dict__)
        if self.html:
            dbx_dict["html"] = deepcopy(self.html.__dict__)
        return dbx_dict
