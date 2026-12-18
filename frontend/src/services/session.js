const KEY = 'hs_token';

export function getToken() {
  return sessionStorage.getItem(KEY) || localStorage.getItem(KEY);
}

export function clearSession() {
  for (const storage of [sessionStorage, localStorage]) {
    storage.removeItem(KEY);
    storage.removeItem('hs_user');
  }
}

export function storeToken(value, remember = !sessionStorage.getItem(KEY)) {
  const storage = remember ? localStorage : sessionStorage;
  const other = remember ? sessionStorage : localStorage;
  other.removeItem(KEY);
  other.removeItem('hs_user');
  storage.removeItem('hs_user');
  storage.setItem(KEY, value);
}
