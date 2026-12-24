export class MultiSelect {
    constructor(element) {
        this.element = element;
        this.element.multiSelect = this;

        Object.defineProperty(element, 'value', {
            get: () => {return this.value}
        });
    }

    get value() {
        const value = this.element.querySelector('select').value;
        console.log(value)
        return value;
    }
};

export function initMultiselects() {
    for (const element of document.querySelectorAll('.searchable-multiselect')) {
        new MultiSelect(element);
    }
};