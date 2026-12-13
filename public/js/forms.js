/**
 * Общая логика модальных форм: открытие/закрытие <dialog>, вывод ошибок
 * по полям (aria-invalid + текст под полем), блокировка кнопки на время запроса.
 */

/** Открывает модальное окно и запоминает, куда вернуть фокус после закрытия. */
export function openDialog(dialog) {
  dialog.returnFocusTo = document.activeElement;
  dialog.showModal();
}

/** Закрывает окно; фокус возвращается на кнопку, которая его открыла. */
export function closeDialog(dialog) {
  dialog.close();
}

/** Подключает к окну закрытие по кнопкам [data-close], клику по фону и возврат фокуса. */
export function setupDialog(dialog) {
  dialog.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) closeDialog(dialog);
    // Клик по самому <dialog> — это клик по затемнённому фону вокруг формы
    else if (event.target === dialog) closeDialog(dialog);
  });
  dialog.addEventListener('close', () => {
    const target = dialog.returnFocusTo;
    if (target?.isConnected) target.focus();
  });
}

/** Показывает ошибки валидации: {field: message}. Фокус — на первое ошибочное поле. */
export function showErrors(form, errors = {}, formMessage = '') {
  clearErrors(form);
  let first = null;
  for (const [field, message] of Object.entries(errors)) {
    const input = form.elements.namedItem(field);
    const slot = form.querySelector(`[data-error-for="${field}"]`);
    if (input) input.setAttribute('aria-invalid', 'true');
    if (slot) slot.textContent = message;
    first ??= input;
  }
  form.querySelector('[data-form-error]').textContent = formMessage;
  first?.focus();
}

export function clearErrors(form) {
  form.querySelectorAll('[aria-invalid]').forEach((input) => input.removeAttribute('aria-invalid'));
  form.querySelectorAll('[data-error-for], [data-form-error]').forEach((slot) => { slot.textContent = ''; });
}

/**
 * Выполняет отправку формы: блокирует кнопку, ловит ApiError.
 * Ошибки 400 с details выводятся у полей, остальные — общим сообщением формы.
 * @returns {Promise<boolean>} true, если отправка прошла успешно
 */
export async function submitWith(form, action) {
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  form.setAttribute('aria-busy', 'true');
  try {
    await action();
    return true;
  } catch (error) {
    const details = error.details ?? {};
    showErrors(form, details, Object.keys(details).length ? '' : error.message);
    return false;
  } finally {
    button.disabled = false;
    form.removeAttribute('aria-busy');
  }
}
