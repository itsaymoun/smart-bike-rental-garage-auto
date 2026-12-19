const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Same rules as src/utils/validators.js
export const rules = {
    full_name: (value) => (value.trim() ? '' : 'Enter your full name.'),
    email: (value) =>
        EMAIL_PATTERN.test(value.trim()) ? '' : 'Enter an email address like name@example.com.',
    new_password: (value) => {
        if (value.length < 8) return 'Use at least 8 characters.';
        return new TextEncoder().encode(value).length > 72 ? 'Use a shorter password.' : '';
    },
    password: (value) => (value ? '' : 'Enter your password.'),
    national_id: (value) => {
        if (/^[0-9]{14}$/.test(value)) return '';
        return value
            ? `The national ID has 14 digits. You entered ${value.length}.`
            : 'Enter your 14-digit national ID.';
    }
};

const setError = (input, message) => {
    input.setAttribute('aria-invalid', String(Boolean(message)));
    document.getElementById(`${input.name}-error`).textContent = message;
};

export const showMessage = (form, text, kind = 'error') => {
    const box = form.querySelector('[data-form-message]');

    box.dataset.kind = kind;
    box.hidden = !text;
    box.textContent = text;
};

// checks: { fieldName: rule }
export const setupForm = (form, checks, onSubmit) => {
    const button = form.querySelector('[type=submit]');
    const buttonText = button.textContent;
    const inputs = Object.keys(checks).map((name) => form.elements[name]);

    inputs.forEach((input) => {
        // Clear an error as soon as the value is fixed
        input.addEventListener('input', () => {
            if (input.getAttribute('aria-invalid') === 'true') {
                setError(input, checks[input.name](input.value));
            }
        });
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (button.disabled) return;

        showMessage(form, '');
        inputs.forEach((input) => setError(input, checks[input.name](input.value)));

        const firstInvalid = inputs.find((input) => input.getAttribute('aria-invalid') === 'true');

        if (firstInvalid) {
            firstInvalid.focus();
            return;
        }

        button.disabled = true;
        button.textContent = button.dataset.busy;

        try {
            await onSubmit(Object.fromEntries(inputs.map((input) => [input.name, input.value])));
        } catch (error) {
            // Show "already registered" next to its field
            const name =
                error.status === 409 &&
                (/national id/i.test(error.message) ? 'national_id' : /email/i.test(error.message) && 'email');
            const input = name && inputs.find((item) => item.name === name);

            if (input) {
                setError(input, `${error.message}.`);
                input.focus();
            } else {
                showMessage(form, error.message);
            }
        } finally {
            button.disabled = false;
            button.textContent = buttonText;
        }
    });

    const toggle = form.querySelector('[data-toggle-password]');

    toggle?.addEventListener('click', () => {
        const show = form.elements.password.type === 'password';

        form.elements.password.type = show ? 'text' : 'password';
        toggle.textContent = show ? 'Hide' : 'Show';
        toggle.setAttribute('aria-pressed', String(show));
    });
};

// Show every digit of the national ID in its own box
export const setupRack = (input) => {
    const docks = input.parentElement.querySelector('.docks');

    docks.append(...Array.from({ length: 14 }, () => document.createElement('span')));

    const draw = () => {
        // Accept Arabic digits too
        const digits = input.value
            .replace(/[٠-٩]/g, (digit) => '٠١٢٣٤٥٦٧٨٩'.indexOf(digit))
            .replace(/\D/g, '')
            .slice(0, 14);

        if (input.value !== digits) input.value = digits;

        [...docks.children].forEach((dock, index) => {
            dock.textContent = digits[index] || '';
            dock.classList.toggle('parked', index < digits.length);
            dock.classList.toggle('next', index === digits.length);
        });
    };

    // Keep the cursor at the end
    const caretToEnd = () => {
        if (input.selectionStart === input.selectionEnd) {
            input.setSelectionRange(input.value.length, input.value.length);
        }
    };

    input.addEventListener('input', () => {
        draw();
        caretToEnd();
    });
    ['focus', 'click', 'keyup'].forEach((type) => input.addEventListener(type, caretToEnd));
    draw();
};
