/**
 * Autofill helper — fills form fields and dispatches events for framework compatibility.
 */

/**
 * Dispatch synthetic events that React, Angular, Vue, etc. listen for.
 */
function dispatchInputEvents(element: HTMLInputElement): void {
  // Focus
  element.dispatchEvent(new FocusEvent('focus', { bubbles: true }));
  element.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

  // Input (React uses this)
  element.dispatchEvent(new Event('input', { bubbles: true }));

  // Change
  element.dispatchEvent(new Event('change', { bubbles: true }));

  // Key events (some frameworks listen for these)
  element.dispatchEvent(
    new KeyboardEvent('keydown', { bubbles: true, key: 'a' }),
  );
  element.dispatchEvent(
    new KeyboardEvent('keyup', { bubbles: true, key: 'a' }),
  );

  // Blur
  element.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
  element.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
}

/**
 * Set the value of an input using the native setter to bypass React's
 * synthetic event system.
 */
function setNativeValue(element: HTMLInputElement, value: string): void {
  const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )?.set;

  if (nativeInputValueSetter) {
    nativeInputValueSetter.call(element, value);
  } else {
    element.value = value;
  }
}

/**
 * Fill username and password fields with the provided credentials.
 */
export function fillFields(
  usernameField: HTMLInputElement | null,
  passwordField: HTMLInputElement | null,
  username: string,
  password: string,
): void {
  if (usernameField) {
    usernameField.focus();
    setNativeValue(usernameField, username);
    dispatchInputEvents(usernameField);
  }

  if (passwordField) {
    passwordField.focus();
    setNativeValue(passwordField, password);
    dispatchInputEvents(passwordField);
  }
}
