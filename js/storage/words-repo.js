import { getDb, getFieldValue } from './firebase.js';

const CATEGORIES_COLLECTION = 'categories';

let cachedCategories = [];

function formatError(error, fallbackMessage) {
    if (error?.code === 'failed-precondition') {
        return 'Falta un índice en Firestore para consultar las categorías.';
    }
    return error?.message || fallbackMessage;
}

function getCollectionRef() {
    const db = getDb();
    if (!db) {
        return null;
    }
    return db.collection(CATEGORIES_COLLECTION);
}

export function getCachedCategories() {
    return cachedCategories;
}

export async function loadCategories() {
    const collection = getCollectionRef();
    if (!collection) {
        return {
            success: false,
            categories: cachedCategories,
            error: 'No se pudo conectar con Firebase.',
        };
    }

    try {
        const snapshot = await collection.orderBy('createdAt', 'desc').get();
        const categories = [];

        snapshot.forEach((doc) => {
            const data = doc.data() || {};
            categories.push({
                id: doc.id,
                name: data.name ?? 'Sin nombre',
                words: Array.isArray(data.words) ? data.words : [],
                createdAt: data.createdAt ?? null,
            });
        });

        cachedCategories = categories;
        return { success: true, categories };
    } catch (error) {
        console.error('Error al cargar categorías:', error);
        return {
            success: false,
            categories: cachedCategories,
            error: formatError(error, 'Error al cargar las categorías.'),
        };
    }
}

export async function createCategory(name) {
    const collection = getCollectionRef();
    const fieldValue = getFieldValue();
    if (!collection || !fieldValue) {
        return { success: false, error: 'Firebase no está disponible.' };
    }

    const cleanName = String(name ?? '').trim();
    if (!cleanName) {
        return { success: false, error: 'El nombre de la categoría no puede estar vacío.' };
    }

    try {
        const docRef = await collection.add({
            name: cleanName,
            words: [],
            createdAt: fieldValue.serverTimestamp(),
        });

        await loadCategories();
        return { success: true, id: docRef.id };
    } catch (error) {
        console.error('Error al crear categoría:', error);
        return { success: false, error: formatError(error, 'No se pudo crear la categoría.') };
    }
}

export async function renameCategory(categoryId, newName) {
    const collection = getCollectionRef();
    if (!collection) {
        return { success: false, error: 'Firebase no está disponible.' };
    }

    const cleanName = String(newName ?? '').trim();
    if (!cleanName) {
        return { success: false, error: 'El nombre de la categoría no puede estar vacío.' };
    }

    try {
        await collection.doc(categoryId).update({ name: cleanName });
        await loadCategories();
        return { success: true };
    } catch (error) {
        console.error('Error al renombrar categoría:', error);
        return { success: false, error: formatError(error, 'No se pudo actualizar la categoría.') };
    }
}

export async function deleteCategory(categoryId) {
    const collection = getCollectionRef();
    if (!collection) {
        return { success: false, error: 'Firebase no está disponible.' };
    }

    try {
        await collection.doc(categoryId).delete();
        await loadCategories();
        return { success: true };
    } catch (error) {
        console.error('Error al eliminar categoría:', error);
        return { success: false, error: formatError(error, 'No se pudo eliminar la categoría.') };
    }
}

export async function addWord(categoryId, word) {
    const collection = getCollectionRef();
    const fieldValue = getFieldValue();
    if (!collection || !fieldValue) {
        return { success: false, error: 'Firebase no está disponible.' };
    }

    const cleanWord = String(word ?? '').trim().toUpperCase();
    if (!cleanWord) {
        return { success: false, error: 'La palabra no puede estar vacía.' };
    }

    const category = cachedCategories.find((item) => item.id === categoryId);
    if (category?.words?.some((existing) => existing.toUpperCase() === cleanWord)) {
        return { success: false, error: 'La palabra ya existe en esta categoría.' };
    }

    try {
        await collection.doc(categoryId).update({
            words: fieldValue.arrayUnion(cleanWord),
        });
        await loadCategories();
        return { success: true };
    } catch (error) {
        console.error('Error al agregar palabra:', error);
        return { success: false, error: formatError(error, 'No se pudo agregar la palabra.') };
    }
}

export async function updateWord(categoryId, oldWord, newWord) {
    const collection = getCollectionRef();
    const fieldValue = getFieldValue();
    if (!collection || !fieldValue) {
        return { success: false, error: 'Firebase no está disponible.' };
    }

    const cleanNewWord = String(newWord ?? '').trim().toUpperCase();
    if (!cleanNewWord) {
        return { success: false, error: 'La palabra no puede estar vacía.' };
    }

    const category = cachedCategories.find((item) => item.id === categoryId);
    if (
        cleanNewWord !== String(oldWord ?? '').toUpperCase() &&
        category?.words?.some((existing) => existing.toUpperCase() === cleanNewWord)
    ) {
        return { success: false, error: 'Esa palabra ya existe en esta categoría.' };
    }

    try {
        const docRef = collection.doc(categoryId);
        await docRef.update({
            words: fieldValue.arrayRemove(oldWord),
        });
        await docRef.update({
            words: fieldValue.arrayUnion(cleanNewWord),
        });
        await loadCategories();
        return { success: true };
    } catch (error) {
        console.error('Error al actualizar palabra:', error);
        return { success: false, error: formatError(error, 'No se pudo actualizar la palabra.') };
    }
}

export async function removeWord(categoryId, word) {
    const collection = getCollectionRef();
    const fieldValue = getFieldValue();
    if (!collection || !fieldValue) {
        return { success: false, error: 'Firebase no está disponible.' };
    }

    try {
        await collection.doc(categoryId).update({
            words: fieldValue.arrayRemove(word),
        });
        await loadCategories();
        return { success: true };
    } catch (error) {
        console.error('Error al eliminar palabra:', error);
        return { success: false, error: formatError(error, 'No se pudo eliminar la palabra.') };
    }
}
