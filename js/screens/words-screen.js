import {
    addWord,
    createCategory,
    deleteCategory,
    getCachedCategories,
    loadCategories,
    removeWord,
    renameCategory,
    updateWord,
} from '../storage/words-repo.js';
import { ICONS, escapeHtml } from './ui-helpers.js';

export function mount(container, { navigate }) {
    const state = {
        categories: getCachedCategories(),
        selectedCategoryId: null,
        isLoading: true,
        isBusy: false,
        loadError: null,
        feedback: null,
        newWordValue: '',
        wordFilter: '',
        modal: null,
    };

    let disposed = false;

    function syncSelectedCategory() {
        if (state.categories.length === 0) {
            state.selectedCategoryId = null;
            return;
        }
        const stillExists = state.categories.some((cat) => cat.id === state.selectedCategoryId);
        if (!stillExists) {
            state.selectedCategoryId = state.categories[0].id;
            state.wordFilter = '';
        }
    }

    function getSelectedCategory() {
        return state.categories.find((cat) => cat.id === state.selectedCategoryId) ?? null;
    }

    async function fetchCategories() {
        state.isLoading = true;
        state.loadError = null;
        render();

        const result = await loadCategories();
        if (disposed) return;

        state.isLoading = false;
        state.categories = result.categories || [];
        state.loadError = result.success ? null : result.error;
        syncSelectedCategory();
        render();
    }

    function openTextModal({ action, title, placeholder, value = '', maxLength = 50, targetId = null, targetWord = null }) {
        state.modal = {
            kind: 'text',
            action,
            title,
            placeholder,
            value,
            maxLength,
            targetId,
            targetWord,
            error: null,
        };
        render();

        const input = container.querySelector('#modalTextInput');
        if (input) {
            input.focus();
            input.setSelectionRange(input.value.length, input.value.length);
        }
    }

    function openConfirmModal({ action, title, message, confirmLabel, targetId = null, targetWord = null }) {
        state.modal = {
            kind: 'confirm',
            action,
            title,
            message,
            confirmLabel,
            targetId,
            targetWord,
            error: null,
        };
        render();
    }

    function closeModal() {
        if (state.isBusy || !state.modal) return;
        state.modal = null;
        render();
    }

    async function handleInlineAddWord({ keepFocus = false } = {}) {
        if (state.isBusy || !state.selectedCategoryId) return;

        const input = container.querySelector('#newWordInput');
        const rawWord = input ? input.value : state.newWordValue;
        const cleanWord = String(rawWord ?? '').trim();

        if (!cleanWord) {
            state.feedback = { type: 'danger', text: 'Escribí una palabra antes de agregar.' };
            render();
            if (keepFocus) container.querySelector('#newWordInput')?.focus();
            return;
        }

        state.isBusy = true;
        state.feedback = null;
        render();

        const result = await addWord(state.selectedCategoryId, cleanWord);
        if (disposed) return;

        state.isBusy = false;
        if (result.success) {
            state.categories = getCachedCategories();
            state.newWordValue = '';
            state.feedback = { type: 'success', text: `Palabra "${cleanWord.toUpperCase()}" agregada.` };
        } else {
            state.feedback = { type: 'danger', text: result.error || 'No se pudo agregar la palabra.' };
        }

        render();
        if (keepFocus) {
            container.querySelector('#newWordInput')?.focus();
        }
    }

    async function submitModal() {
        if (state.isBusy || !state.modal) return;

        const modal = state.modal;

        if (modal.kind === 'text') {
            const input = container.querySelector('#modalTextInput');
            const trimmed = String(input ? input.value : modal.value).trim();

            if (!trimmed) {
                modal.error = 'Este campo no puede quedar vacío.';
                render();
                container.querySelector('#modalTextInput')?.focus();
                return;
            }

            state.isBusy = true;
            modal.error = null;
            render();

            let result;
            if (modal.action === 'create-category') {
                result = await createCategory(trimmed);
            } else if (modal.action === 'rename-category') {
                result = await renameCategory(modal.targetId, trimmed);
            } else if (modal.action === 'edit-word') {
                result = await updateWord(state.selectedCategoryId, modal.targetWord, trimmed);
            }

            if (disposed) return;
            state.isBusy = false;

            if (result?.success) {
                state.categories = getCachedCategories();
                if (modal.action === 'create-category' && result.id) {
                    state.selectedCategoryId = result.id;
                    state.wordFilter = '';
                }
                syncSelectedCategory();
                state.modal = null;
                state.feedback = null;
            } else {
                modal.error = result?.error || 'No se pudo guardar el cambio.';
            }
            render();
            return;
        }

        state.isBusy = true;
        modal.error = null;
        render();

        let result;
        if (modal.action === 'delete-category') {
            result = await deleteCategory(modal.targetId);
        } else if (modal.action === 'delete-word') {
            result = await removeWord(state.selectedCategoryId, modal.targetWord);
        }

        if (disposed) return;
        state.isBusy = false;

        if (result?.success) {
            state.categories = getCachedCategories();
            syncSelectedCategory();
            state.modal = null;
            state.feedback = null;
        } else {
            modal.error = result?.error || 'No se pudo completar la eliminación.';
        }
        render();
    }

    function buildWordsListHtml(category) {
        const words = Array.isArray(category?.words) ? category.words : [];
        if (words.length === 0) {
            return '<div class="words-empty">Esta categoría todavía no tiene palabras.</div>';
        }

        const query = state.wordFilter.trim().toLowerCase();
        const filtered = query
            ? words.filter((word) => String(word).toLowerCase().includes(query))
            : words;

        if (filtered.length === 0) {
            return '<div class="words-empty">No hay palabras que coincidan con el filtro.</div>';
        }

        return filtered.map((word) => `
            <div class="word-row">
                <span class="word-text">${escapeHtml(word)}</span>
                <div class="row-actions">
                    <button
                        type="button"
                        class="btn-icon-app"
                        data-action="edit-word"
                        data-word="${escapeHtml(word)}"
                        aria-label="Editar ${escapeHtml(word)}"
                        ${state.isBusy ? 'disabled' : ''}
                    >${ICONS.edit}</button>
                    <button
                        type="button"
                        class="btn-icon-app is-danger"
                        data-action="delete-word"
                        data-word="${escapeHtml(word)}"
                        aria-label="Eliminar ${escapeHtml(word)}"
                        ${state.isBusy ? 'disabled' : ''}
                    >${ICONS.trash}</button>
                </div>
            </div>
        `).join('');
    }

    function renderModalHtml() {
        const modal = state.modal;
        if (!modal) return '';

        const bodyHtml = modal.kind === 'text'
            ? `
                <input
                    type="text"
                    id="modalTextInput"
                    class="app-input"
                    placeholder="${escapeHtml(modal.placeholder)}"
                    maxlength="${modal.maxLength}"
                    value="${escapeHtml(modal.value)}"
                    autocomplete="off"
                    ${state.isBusy ? 'disabled' : ''}
                >
            `
            : `<p class="mb-0">${escapeHtml(modal.message)}</p>`;

        const confirmBtnClass = modal.kind === 'confirm' ? 'btn-accent-red' : 'btn-accent-cyan';
        const confirmLabel = modal.kind === 'confirm'
            ? (state.isBusy ? 'Eliminando...' : modal.confirmLabel)
            : (state.isBusy ? 'Guardando...' : 'Guardar');

        return `
            <div class="app-modal-backdrop" data-action="modal-backdrop">
                <div class="app-modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
                    <h2 id="modalTitle" class="app-modal-title">${escapeHtml(modal.title)}</h2>
                    <div class="app-modal-body">
                        ${bodyHtml}
                        ${modal.error ? `
                            <div class="app-alert app-alert-danger mt-3">${ICONS.alert}<span>${escapeHtml(modal.error)}</span></div>
                        ` : ''}
                    </div>
                    <div class="app-modal-actions">
                        <button
                            type="button"
                            class="btn-app btn-ghost"
                            data-action="close-modal"
                            ${state.isBusy ? 'disabled' : ''}
                        >Cancelar</button>
                        <button
                            type="button"
                            class="btn-app ${confirmBtnClass}"
                            data-action="submit-modal"
                            ${state.isBusy ? 'disabled' : ''}
                        >${escapeHtml(confirmLabel)}</button>
                    </div>
                </div>
            </div>
        `;
    }

    function render() {
        const selectedCategory = getSelectedCategory();
        const wordsCount = Array.isArray(selectedCategory?.words) ? selectedCategory.words.length : 0;

        let categoriesHtml = '';
        if (state.isLoading && state.categories.length === 0) {
            categoriesHtml = '<div class="words-empty">Cargando categorías desde Firebase...</div>';
        } else if (state.categories.length === 0) {
            categoriesHtml = '<div class="words-empty">Todavía no hay categorías. Creá la primera.</div>';
        } else {
            categoriesHtml = state.categories.map((cat) => {
                const count = Array.isArray(cat.words) ? cat.words.length : 0;
                const activeClass = cat.id === state.selectedCategoryId ? 'is-active' : '';
                return `
                    <div
                        class="category-row ${activeClass}"
                        data-action="select-category"
                        data-id="${escapeHtml(cat.id)}"
                        role="button"
                        tabindex="0"
                    >
                        <div class="category-meta">
                            <span class="category-name">${escapeHtml(cat.name)}</span>
                            <span class="category-count">${count} palabras</span>
                        </div>
                        <div class="row-actions">
                            <button
                                type="button"
                                class="btn-icon-app"
                                data-action="rename-category"
                                data-id="${escapeHtml(cat.id)}"
                                aria-label="Renombrar ${escapeHtml(cat.name)}"
                                ${state.isBusy ? 'disabled' : ''}
                            >${ICONS.edit}</button>
                            <button
                                type="button"
                                class="btn-icon-app is-danger"
                                data-action="delete-category"
                                data-id="${escapeHtml(cat.id)}"
                                aria-label="Eliminar ${escapeHtml(cat.name)}"
                                ${state.isBusy ? 'disabled' : ''}
                            >${ICONS.trash}</button>
                        </div>
                    </div>
                `;
            }).join('');
        }

        const wordsSectionHtml = !selectedCategory
            ? '<div class="words-empty">Elegí una categoría para ver y editar sus palabras.</div>'
            : `
                <div class="word-add-bar">
                    <input
                        type="text"
                        id="newWordInput"
                        class="app-input"
                        placeholder="Agregar palabra rápida..."
                        maxlength="30"
                        value="${escapeHtml(state.newWordValue)}"
                        autocomplete="off"
                        ${state.isBusy ? 'disabled' : ''}
                    >
                    <button
                        type="button"
                        class="btn-app btn-primary-brand"
                        data-action="add-word"
                        ${state.isBusy ? 'disabled' : ''}
                    >${ICONS.plus}<span>Agregar</span></button>
                </div>

                ${wordsCount > 5 ? `
                    <input
                        type="search"
                        id="wordFilterInput"
                        class="app-input"
                        placeholder="Filtrar palabras..."
                        value="${escapeHtml(state.wordFilter)}"
                    >
                ` : ''}

                <div id="wordsListContainer" class="words-list">
                    ${buildWordsListHtml(selectedCategory)}
                </div>
            `;

        container.innerHTML = `
            <main class="screen-container">
                <header class="screen-header">
                    <div class="screen-header-left">
                        <button type="button" class="btn-app btn-ghost" data-action="back" aria-label="Volver al inicio">
                            ${ICONS.arrowLeft}
                            <span>Volver</span>
                        </button>
                        <h1 class="screen-title">Banco de palabras</h1>
                    </div>
                </header>

                ${state.loadError ? `
                    <div class="app-alert app-alert-danger justify-content-between flex-wrap mb-3">
                        <span class="d-inline-flex align-items-center gap-2">${ICONS.alert}<span>${escapeHtml(state.loadError)}</span></span>
                        <button type="button" class="btn-app btn-ghost" data-action="retry-load">
                            Reintentar
                        </button>
                    </div>
                ` : ''}

                ${state.feedback ? `
                    <div class="app-alert ${state.feedback.type === 'success' ? 'app-alert-success' : 'app-alert-danger'} mb-3">
                        ${state.feedback.type === 'success' ? ICONS.check : ICONS.alert}
                        <span>${escapeHtml(state.feedback.text)}</span>
                    </div>
                ` : ''}

                <div class="words-layout">
                    <section class="app-card words-panel-card stagger-item" style="--delay: 40ms;">
                        <div class="words-panel-header">
                            <div class="words-panel-title-group">
                                <span class="mono-tag">Colección</span>
                                <h2 class="words-panel-title">Categorías</h2>
                            </div>
                            <button
                                type="button"
                                class="btn-app btn-accent-cyan"
                                data-action="new-category"
                                ${state.isBusy ? 'disabled' : ''}
                            >${ICONS.plus}<span>Nueva</span></button>
                        </div>

                        <div class="categories-list">
                            ${categoriesHtml}
                        </div>
                    </section>

                    <section class="app-card words-panel-card stagger-item" style="--delay: 90ms;">
                        <div class="words-panel-header">
                            <div class="words-panel-title-group">
                                <span class="mono-tag">Contenido</span>
                                <h2 class="words-panel-title">
                                    ${selectedCategory ? escapeHtml(selectedCategory.name) : 'Palabras'}
                                </h2>
                            </div>
                            ${selectedCategory ? `
                                <span class="badge-soft badge-soft-cyan">${wordsCount}</span>
                            ` : ''}
                        </div>

                        ${wordsSectionHtml}
                    </section>
                </div>
            </main>
            ${renderModalHtml()}
        `;
    }

    function onClick(event) {
        if (event.target.dataset.action === 'modal-backdrop') {
            closeModal();
            return;
        }

        const actionEl = event.target.closest('[data-action]');
        if (!actionEl) return;

        const { action, id, word } = actionEl.dataset;

        if (action === 'back') {
            navigate('home');
        } else if (action === 'retry-load') {
            fetchCategories();
        } else if (action === 'new-category') {
            openTextModal({
                action: 'create-category',
                title: 'Nueva categoría',
                placeholder: 'Nombre de la categoría',
                maxLength: 50,
            });
        } else if (action === 'select-category') {
            if (state.selectedCategoryId !== id) {
                state.selectedCategoryId = id;
                state.wordFilter = '';
                state.feedback = null;
                render();
            }
        } else if (action === 'rename-category') {
            const cat = state.categories.find((item) => item.id === id);
            if (!cat) return;
            openTextModal({
                action: 'rename-category',
                title: 'Editar categoría',
                placeholder: 'Nombre de la categoría',
                value: cat.name,
                maxLength: 50,
                targetId: cat.id,
            });
        } else if (action === 'delete-category') {
            const cat = state.categories.find((item) => item.id === id);
            if (!cat) return;
            const count = Array.isArray(cat.words) ? cat.words.length : 0;
            const detail = count > 0
                ? `¿Querés eliminar "${cat.name}" y sus ${count} palabras?`
                : `¿Querés eliminar la categoría "${cat.name}"?`;
            openConfirmModal({
                action: 'delete-category',
                title: 'Eliminar categoría',
                message: detail,
                confirmLabel: 'Eliminar',
                targetId: cat.id,
            });
        } else if (action === 'add-word') {
            handleInlineAddWord({ keepFocus: true });
        } else if (action === 'edit-word') {
            openTextModal({
                action: 'edit-word',
                title: 'Editar palabra',
                placeholder: 'Escribí la palabra',
                value: word ?? '',
                maxLength: 30,
                targetWord: word ?? '',
            });
        } else if (action === 'delete-word') {
            openConfirmModal({
                action: 'delete-word',
                title: 'Eliminar palabra',
                message: `¿Querés eliminar la palabra "${word ?? ''}"?`,
                confirmLabel: 'Eliminar',
                targetWord: word ?? '',
            });
        } else if (action === 'close-modal') {
            closeModal();
        } else if (action === 'submit-modal') {
            submitModal();
        }
    }

    function onInput(event) {
        if (event.target.id === 'newWordInput') {
            state.newWordValue = event.target.value;
        } else if (event.target.id === 'modalTextInput' && state.modal) {
            state.modal.value = event.target.value;
        } else if (event.target.id === 'wordFilterInput') {
            state.wordFilter = event.target.value;
            const listContainer = container.querySelector('#wordsListContainer');
            const selected = getSelectedCategory();
            if (listContainer && selected) {
                listContainer.innerHTML = buildWordsListHtml(selected);
            }
        }
    }

    function onKeyDown(event) {
        if (event.target.id === 'newWordInput' && event.key === 'Enter') {
            event.preventDefault();
            handleInlineAddWord({ keepFocus: true });
        } else if (event.target.id === 'modalTextInput' && event.key === 'Enter') {
            event.preventDefault();
            submitModal();
        } else if (
            event.target.dataset?.action === 'select-category' &&
            (event.key === 'Enter' || event.key === ' ')
        ) {
            event.preventDefault();
            state.selectedCategoryId = event.target.dataset.id;
            state.wordFilter = '';
            render();
        }
    }

    function onDocumentKeyDown(event) {
        if (event.key === 'Escape' && state.modal) {
            closeModal();
        }
    }

    container.addEventListener('click', onClick);
    container.addEventListener('input', onInput);
    container.addEventListener('keydown', onKeyDown);
    document.addEventListener('keydown', onDocumentKeyDown);

    syncSelectedCategory();
    render();
    fetchCategories();

    return () => {
        disposed = true;
        container.removeEventListener('click', onClick);
        container.removeEventListener('input', onInput);
        container.removeEventListener('keydown', onKeyDown);
        document.removeEventListener('keydown', onDocumentKeyDown);
    };
}
