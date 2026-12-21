(function (root) {
  'use strict';

  const DB_NAME = 'controle-financeiro-v1';
  const DB_VERSION = 1;
  const STORE_NAME = 'transactions';
  let opening;

  function openDatabase() {
    if (opening) return opening;
    opening = new Promise((resolve, reject) => {
      if (!root.indexedDB) {
        reject(new Error('Este navegador não oferece armazenamento local compatível.'));
        return;
      }
      const request = root.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('date', 'date', { unique: false });
          store.createIndex('type', 'type', { unique: false });
          store.createIndex('category', 'category', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Não foi possível abrir os dados financeiros.'));
      request.onblocked = () => reject(new Error('Feche outras abas do Controle Financeiro e tente novamente.'));
    });
    return opening;
  }

  function requestResult(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Falha ao acessar os dados financeiros.'));
    });
  }

  async function getAll() {
    const db = await openDatabase();
    const tx = db.transaction(STORE_NAME, 'readonly');
    return requestResult(tx.objectStore(STORE_NAME).getAll());
  }

  async function put(transaction) {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(transaction);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Não foi possível salvar o lançamento.'));
      tx.onabort = () => reject(tx.error || new Error('O salvamento foi cancelado.'));
    });
    return transaction;
  }

  async function putMany(transactions) {
    if (!transactions || !transactions.length) return;
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const transaction of transactions) store.put(transaction);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Não foi possível importar os lançamentos.'));
      tx.onabort = () => reject(tx.error || new Error('A importação dos lançamentos foi cancelada.'));
    });
  }

  async function remove(id) {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(String(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Não foi possível excluir o lançamento.'));
      tx.onabort = () => reject(tx.error || new Error('A exclusão foi cancelada.'));
    });
  }

  async function count() {
    const db = await openDatabase();
    const tx = db.transaction(STORE_NAME, 'readonly');
    return requestResult(tx.objectStore(STORE_NAME).count());
  }

  root.FinanceStorage = { openDatabase, getAll, put, putMany, remove, count, DB_NAME, STORE_NAME };
})(typeof globalThis !== 'undefined' ? globalThis : this);
