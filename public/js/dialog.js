import { element } from './format.js';

const dialog = document.getElementById('dialog');
const find = (name) => dialog.querySelector(`[data-dialog-${name}]`);

const open = (title, text) => {
    find('title').textContent = title;
    find('text').textContent = text;
    find('error').textContent = '';
    dialog.showModal();
};

export const closeDialog = () => dialog.open && dialog.close();

// Ask for a note. actions: [{ label, run(note), plain }]
export const askNote = ({ title, text, label, missing, actions }) => {
    const note = element('textarea');
    const noteLabel = element('label', '', label);

    note.id = 'dialog-note';
    note.rows = 4;
    note.maxLength = 1000;
    note.setAttribute('aria-describedby', 'dialog-error');
    noteLabel.htmlFor = note.id;
    find('content').className = 'field';
    find('content').replaceChildren(noteLabel, note);

    const buttons = actions.map((action) => {
        const button = element('button', action.plain ? 'button button-second' : 'button', action.label);

        button.type = 'button';
        button.addEventListener('click', async () => {
            if (!note.value.trim()) {
                find('error').textContent = missing;
                note.setAttribute('aria-invalid', 'true');
                note.focus();
                return;
            }

            buttons.forEach((item) => (item.disabled = true));

            try {
                await action.run(note.value.trim());
                closeDialog();
            } catch (error) {
                find('error').textContent = `${error.message.replace(/\.$/, '')}.`;
            } finally {
                buttons.forEach((item) => (item.disabled = false));
            }
        });
        return button;
    });

    find('actions').replaceChildren(...buttons);
    open(title, text);
    note.focus();
};

// Show an image with a print button
export const showPicture = ({ title, text, source, alt }) => {
    const image = element('img');

    image.src = source;
    image.alt = alt;
    find('content').className = 'dialog-picture';
    find('content').replaceChildren(image);

    const print = element('button', 'button', 'Print');

    print.type = 'button';
    print.addEventListener('click', () => window.print());
    find('actions').replaceChildren(print);
    open(title, text);
};

find('close').addEventListener('click', closeDialog);
