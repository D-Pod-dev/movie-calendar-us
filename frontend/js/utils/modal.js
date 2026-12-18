export const modalOverlay = document.getElementById('modal-overlay');

let lastFocused = null;

export function showModal(modalId) {
    const modal = document.getElementById(modalId);

    if (modalOverlay.contains(modal)) {
        if (!modalOverlay.contains(document.activeElement)) {
            lastFocused = document.activeElement;
        }
        
        closeModals();

        modalOverlay.hidden = false;
        modal.hidden = false;

        modal.querySelector('.close-button').focus();
    } else {
        throw new Error(`Element ID '${modalId}' does not point to an element in the modal overlay.`)
    };
};

export function closeModals() {
    const wasOpen = !modalOverlay.hidden;
    
    for (const modal of modalOverlay.children) {
        if (wasOpen) {
            const checkbox = modal.querySelector('.dont-show-again');
            const key = modal.dataset.hideKey;

            if (checkbox && key) {
                if (checkbox.checked) {
                    localStorage.setItem(key, 'true');
                } else {
                    localStorage.removeItem(key);
                }
            }
        };

        modal.hidden = true;
    }

    modalOverlay.hidden = true;

    if (wasOpen) lastFocused?.focus();
};

modalOverlay.addEventListener("click", (event) => {
    if (event.target === modalOverlay || event.target.closest('.close-button')) {
        closeModals();
    }
});

document.addEventListener("keydown", (event) => {
    if (!modalOverlay.hidden && event.key === 'Escape') {
        closeModals();
    }
});