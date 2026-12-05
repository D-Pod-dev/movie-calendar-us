export const modalOverlay = document.getElementById('modal-overlay');

export function showModal(modalId) {
    const modal = document.getElementById(modalId);
    
    if (modalOverlay.contains(modal)) {
        closeModal();

        modalOverlay.hidden = false;
        modal.hidden = false;

        modalOverlay.addEventListener("click", (event) => {
            if (event.target === modalOverlay) {
                closeModal();
            }
        });
    } else {
        throw new Error(`Element ID '{modalId}' does not point to an element in the modal overlay.`)
    };
};

export function closeModal() {
    for (const modal of modalOverlay.children) {
        modal.hidden = true;
    }

    modalOverlay.hidden = true;
};