export class MultiSelect {
    constructor(element) {
        this.element = element;
        this.element.multiSelect = this;

        Object.defineProperty(element, 'value', {
            get: () => {return this.value}
        });

        this.initElements();
        this.addListeners();
        this.close();
    }

    initElements() {
        this.element.tabIndex = -1;
        
        this.openButton = document.createElement('button');
        this.openButton.type = 'button';
        
        this.element.append(this.openButton);

        this.textInput = document.createElement('input');
        this.textInput.type = 'text';
        this.textInput.placeholder = 'Search for an option';

        this.element.append(this.textInput);

        this.clearButton = document.createElement('button');
        this.clearButton.className = 'clear-selection';
        this.clearButton.innerHTML = '<i class="fa-solid fa-xmark"></i>';
        this.clearButton.hidden = true;

        this.element.append(this.clearButton)

        this.optionsContainer = document.createElement('div');
        this.optionsContainer.className = 'options-container';

        this.optionsList = document.createElement('div');
        this.optionsList.className = 'options-list';
        
        for (const givenOptionElement of this.element.querySelectorAll('option')) {
            const optionElement = document.createElement('label')
            optionElement.className = 'multiselect-option';
            
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.value = givenOptionElement.value;
            
            optionElement.append(checkbox);
            optionElement.append(givenOptionElement.textContent);
            
            givenOptionElement.hidden = true;

            this.optionsList.append(optionElement);
        }
        
        this.optionsContainer.append(this.optionsList);
        this.element.append(this.optionsContainer);
    }

    addListeners() {
        this.openButton.addEventListener('click', () => {
            this.open()
        });
        
        this.element.addEventListener('focusout', (event) => {
            if (!this.element.contains(event.relatedTarget)) {
                if (!this.optionsContainer.hidden) this.element.dispatchEvent(new Event('close'));
                this.close();
            }
        })

        this.textInput.addEventListener('input', () => {
            this.filter();
        })

        this.element.addEventListener('change', () => {
            this.clearButton.hidden = (!this.element.value.length);
        })

        this.clearButton.addEventListener('click', () => {
            this.clear();
        })
    }

    open() {
        this.textInput.hidden = false;
        this.optionsContainer.hidden = false;
        
        this.textInput.focus();
        
        this.openButton.hidden = true;

        this.element.classList.toggle('open', true);
    }

    close() {
        this.textInput.hidden = true;
        this.textInput.value = '';
        this.optionsContainer.hidden = true;
        
        const curValues = this.element.value;
        this.openButton.textContent = (curValues.length)? curValues.join(', ') : "Select...";
        this.openButton.hidden = false;

        this.element.classList.toggle('open', false);
    }

    filter() {
        const searchContent = this.textInput.value.toLowerCase();
        
        this.optionsList.querySelectorAll('label').forEach((label) => {
            label.hidden = (!(
                label.textContent.toLowerCase().includes(searchContent) || 
                label.querySelector('input[type=checkbox]').value.toLowerCase().includes(searchContent)))
        })
    }

    clear() {
        for (const label of this.optionsList.querySelectorAll('label')) {
            const checkbox = label.querySelector('input[type="checkbox"]');
            checkbox.checked = false;
        }

        this.clearButton.hidden = true;
    }

    get value() {
        const values = Array.from(
            this.optionsList.querySelectorAll('input[type="checkbox"]:checked'),
            checkbox => checkbox.value
        )
        console.log(values)
        return values;
    }
};

export function initMultiselects() {
    for (const element of document.querySelectorAll('.searchable-multiselect')) {
        new MultiSelect(element);
    }
};