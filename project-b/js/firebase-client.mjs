import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, browserLocalPersistence, setPersistence, signInWithPopup, signInWithRedirect, getRedirectResult, reauthenticateWithPopup, onAuthStateChanged, signOut as firebaseSignOut } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore, collection, doc, getDocFromServer, getDocsFromServer, runTransaction, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { getStorage, ref, listAll, getMetadata, uploadBytesResumable, getBytes, deleteObject } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-storage.js';
import { AppError, fail, clone, id, validate, sourceKey } from './domain.mjs?v=google-calendar-sync-20261214';

const collectionNames = ['semesters', 'courses', 'classSessions', 'items', 'messages', 'imports', 'emailRules', 'fileRules'];
const timestampFields = {
  semesters: [], courses: [], classSessions: ['deletedAt'],
  items: ['dueAt', 'endAt', 'completedAt', 'deletedAt'],
  messages: ['publishedAt', 'readAt', 'deletedAt'], emailRules: [], fileRules: []
};
const emptyDatabase = () => ({
  semesters: [], courses: [], classSessions: [], items: [], messages: [], imports: [], emailRules: [], fileRules: [],
  preferences: { id: 'preferences', schemaVersion: 1, revision: 0, activeSemesterId: null, remindersEnabled: true, fontSizePercent: 100, showDemoMail: true, showDemoFiles: true, googleCalendarSyncEnabled: false, googleCalendarReminderMinutes: 30, googleCalendarReminderMethod: 'popup', reminderOffsetsMinutes: [1440, 120], summaryTime: '09:00', timezone: 'Asia/Taipei' }
});
const asIso = value => value?.toDate ? value.toDate().toISOString() : value instanceof Date ? value.toISOString() : value;
const pathFor = (uid, name, key) => name === 'preferences' ? ['users', uid, 'settings', 'preferences'] : name === 'profile' ? ['users', uid] : ['users', uid, name, key];
const errorText = error => {
  const code = error?.code || '';
  if (code === 'auth/unauthorized-domain') return '此網站網域尚未加入 Firebase Authentication 授權網域。';
  if (code === 'auth/operation-not-allowed') return 'Firebase 尚未啟用 Google 登入提供者。';
  if (code === 'auth/popup-blocked') return '瀏覽器封鎖登入視窗，請允許彈出視窗後重試。';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '登入已取消，資料尚未變更。';
  if (code === 'auth/network-request-failed' || code === 'unavailable') return '網路連線中斷，請恢復連線後重試。';
  if (code === 'permission-denied') return 'Firestore 權限規則尚未部署或拒絕此操作。';
  if (code === 'failed-precondition') return 'Firestore 設定尚未完成，請檢查資料庫是否已建立。';
  return error?.message || 'Firebase 操作失敗，請稍後重試。';
};
const mapError = error => error instanceof AppError ? error : new AppError(error?.code || 'FIREBASE_ERROR', errorText(error));

function modelFromSnapshot(name, snapshot) {
  const value = snapshot.data();
  for (const key of timestampFields[name] || []) value[key] = asIso(value[key]) || null;
  value.id = snapshot.id;
  value.createdAt = asIso(value.createdAt);
  value.updatedAt = asIso(value.updatedAt);
  return value;
}

function toFirestore(name, value, old) {
  const result = { ...value, schemaVersion: 1, revision: (old?.revision || 0) + 1, createdAt: old?.createdAt ? new Date(old.createdAt) : serverTimestamp(), updatedAt: serverTimestamp() };
  delete result.id;
  for (const key of timestampFields[name] || []) if (typeof result[key] === 'string') result[key] = new Date(result[key]);
  return result;
}

function stable(value) {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stable(value[key])).join(',') + '}';
  return JSON.stringify(value);
}

export class FirebaseRepository {
  constructor(auth, firestore) {
    this.auth = auth;
    this.firestore = firestore;
    this.cache = null;
    this.cacheUid = null;
    this.profileUid = null;
    this.offline = !navigator.onLine;
  }

  context() {
    const user = this.auth.currentUser;
    if (!user) fail('AUTH_REQUIRED', '請先使用 Google 帳號登入。');
    if (!navigator.onLine) fail('OFFLINE', '目前離線，請恢復連線後重試。');
    return user;
  }

  reference(name, key, uid = this.context().uid) {
    return doc(this.firestore, ...pathFor(uid, name, key));
  }

  async ensureProfile(user) {
    if (this.profileUid === user.uid) return;
    const ref = this.reference('profile', undefined, user.uid);
    await runTransaction(this.firestore, async transaction => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists()) {
        const displayName = String(user.displayName || '同學').trim().slice(0, 80) || '同學';
        transaction.set(ref, { displayName, timezone: 'Asia/Taipei', schemaVersion: 1, revision: 1, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      }
    });
    this.profileUid = user.uid;
  }

  async load() {
    const user = this.context();
    if (this.cacheUid !== user.uid) {
      this.cache = null;
      this.cacheUid = user.uid;
      this.profileUid = null;
    }
    try {
      await this.ensureProfile(user);
      const groups = await Promise.all(collectionNames.filter(name => name !== 'imports').map(async name => {
        const snapshot = await getDocsFromServer(collection(this.firestore, 'users', user.uid, name));
        return [name, snapshot.docs.map(item => modelFromSnapshot(name, item))];
      }));
      const receipts = await getDocsFromServer(collection(this.firestore, 'users', user.uid, 'imports'));
      const preferences = await getDocFromServer(this.reference('preferences', undefined, user.uid));
      const result = emptyDatabase();
      for (const [name, values] of groups) result[name] = values;
      result.imports = receipts.docs.map(item => ({ ...item.data(), id: item.id }));
      result.imports.forEach(item => { item.createdAt = asIso(item.createdAt); });
      if (preferences.exists()) result.preferences = { ...modelFromSnapshot('preferences', preferences), id: 'preferences' };
      this.cache = clone(result);
      return clone(result);
    } catch (error) {
      throw mapError(error);
    }
  }

  read() {
    return clone(this.cache || emptyDatabase());
  }

  key(uid) {
    return 'project-b.mock.v1.' + uid;
  }

  clear() {
    this.cache = null;
    this.cacheUid = null;
    this.profileUid = null;
  }

  async save(name, input, expectedRevision) {
    if (!collectionNames.includes(name) || name === 'imports') fail('VALIDATION_ERROR', '不支援的資料集合。');
    const user = this.context();
    try {
      const database = await this.load();
      const old = database[name].find(item => item.id === input.id);
      if (old && old.revision !== expectedRevision) fail('CONFLICT', '資料已在其他裝置更新。請重新載入後比較。');
      if (old && (old.status === 'deleted' || old.deletedAt)) fail('CONFLICT', '資料已刪除，不能重新啟用。');
      const value = validate(name, clone(input), database);
      if (old && ['courses', 'classSessions', 'items', 'messages'].includes(name) && old.semesterId !== value.semesterId) fail('VALIDATION_ERROR', '既有資料不能跨學期搬動。');
      if (old && name === 'items') for (const key of ['source', 'createdVia', 'sourceMessageId', 'importId', 'evidenceText']) value[key] = old[key];
      if (old && name === 'messages') for (const key of ['source', 'createdVia', 'importId']) value[key] = old[key];
      value.id ||= id();
      const ref = this.reference(name, value.id, user.uid);
      const saved = await runTransaction(this.firestore, async transaction => {
        const snapshot = await transaction.get(ref);
        const current = snapshot.exists() ? modelFromSnapshot(name, snapshot) : null;
        if (current && expectedRevision === undefined) {
          const candidate = { ...value };
          const present = { ...current };
          for (const key of ['id', 'createdAt', 'updatedAt', 'revision', 'schemaVersion']) {
            delete candidate[key];
            delete present[key];
          }
          if (stable(candidate) === stable(present)) return current;
          fail('CONFLICT', '保存結果不明，請重新載入確認後再編輯。');
        }
        if ((current?.revision || 0) !== (expectedRevision || 0)) fail('CONFLICT', '資料已在其他裝置更新。請重新載入後比較。');
        if (current && (current.status === 'deleted' || current.deletedAt)) fail('CONFLICT', '資料已刪除，不能重新啟用。');
        const record = { ...value, revision: (current?.revision || 0) + 1, schemaVersion: 1 };
        transaction.set(ref, toFirestore(name, record, current));
        return { ...record, createdAt: current?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
      });
      return { ...saved, id: value.id };
    } catch (error) {
      throw mapError(error);
    }
  }

  async action(name, key, action, revision) {
    const database = this.cache || await this.load();
    const row = database[name]?.find(item => item.id === key);
    if (!row) fail('NOT_FOUND', '資料不存在。');
    const value = clone(row);
    if (action === 'archive') value.archived = !value.archived;
    if (action === 'toggle') value.enabled = !value.enabled;
    if (action === 'complete') {
      value.status = value.status === 'completed' ? 'open' : 'completed';
      value.completedAt = value.status === 'completed' ? new Date().toISOString() : null;
    }
    if (action === 'delete') {
      if (name === 'items') { value.status = 'deleted'; value.googleCalendarSync = false; }
      value.deletedAt = new Date().toISOString();
    }
    if (action === 'read') value.readAt = value.readAt ? null : new Date().toISOString();
    return this.save(name, value, revision);
  }

  async clearDeletedGoogleCalendarEvent(key, expectedRevision) {
    const user = this.context();
    const ref = this.reference('items', key, user.uid);
    try {
      return await runTransaction(this.firestore, async transaction => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists()) fail('NOT_FOUND', '事項不存在。');
        const current = modelFromSnapshot('items', snapshot);
        if (current.status !== 'deleted' && !current.deletedAt) fail('VALIDATION_ERROR', '只能清除已刪除事項的日曆同步標記。');
        if (current.revision !== expectedRevision) fail('CONFLICT', '資料已在其他裝置更新，請重新載入。');
        const record = { ...current, googleCalendarEventId: null, revision: current.revision + 1, updatedAt: new Date().toISOString() };
        transaction.set(ref, toFirestore('items', record, current));
        return record;
      });
    } catch (error) {
      throw mapError(error);
    }
  }

  async preferences(input, expectedRevision) {
    const user = this.context();
    try {
      const database = await this.load();
      if (database.preferences.revision !== expectedRevision) fail('CONFLICT', '設定已在其他裝置更新，請重新載入。');
      if (input.activeSemesterId && !database.semesters.some(item => item.id === input.activeSemesterId && !item.archived)) fail('VALIDATION_ERROR', '請選擇未封存學期。');
      const fontSizePercent = input.fontSizePercent ?? database.preferences.fontSizePercent ?? 100;
      if (![90, 100, 110, 125, 140].includes(fontSizePercent)) fail('VALIDATION_ERROR', '請選擇有效的字體大小。');
      const showDemoMail = input.showDemoMail ?? database.preferences.showDemoMail ?? true;
      const showDemoFiles = input.showDemoFiles ?? database.preferences.showDemoFiles ?? true;
      if (typeof showDemoMail !== 'boolean' || typeof showDemoFiles !== 'boolean') fail('VALIDATION_ERROR', '示範內容設定無效。');
      const googleCalendarReminderMinutes = Number(input.googleCalendarReminderMinutes ?? database.preferences.googleCalendarReminderMinutes ?? 30);
      if (![0, 5, 10, 15, 30, 60, 120, 1440].includes(googleCalendarReminderMinutes)) fail('VALIDATION_ERROR', '請選擇有效的 Google 日曆提醒時間。');
      const googleCalendarReminderMethod = input.googleCalendarReminderMethod ?? database.preferences.googleCalendarReminderMethod ?? 'popup';
      if (!['popup', 'email'].includes(googleCalendarReminderMethod)) fail('VALIDATION_ERROR', '請選擇有效的 Google 日曆提醒方式。');
      const ref = this.reference('preferences', undefined, user.uid);
      return await runTransaction(this.firestore, async transaction => {
        const snapshot = await transaction.get(ref);
        const current = snapshot.exists() ? modelFromSnapshot('preferences', snapshot) : null;
        if ((current?.revision || 0) !== expectedRevision) fail('CONFLICT', '設定已在其他裝置更新，請重新載入。');
        const record = {
          ...(current || database.preferences),
          activeSemesterId: input.activeSemesterId || null,
          remindersEnabled: !!input.remindersEnabled,
          fontSizePercent,
          showDemoMail,
          showDemoFiles,
          googleCalendarSyncEnabled: !!input.googleCalendarSyncEnabled,
          googleCalendarReminderMinutes,
          googleCalendarReminderMethod,
          reminderOffsetsMinutes: [1440, 120],
          summaryTime: '09:00',
          timezone: 'Asia/Taipei',
          revision: expectedRevision + 1,
          schemaVersion: 1
        };
        transaction.set(ref, {
          activeSemesterId: record.activeSemesterId,
          remindersEnabled: record.remindersEnabled,
          fontSizePercent: record.fontSizePercent,
          showDemoMail: record.showDemoMail,
          showDemoFiles: record.showDemoFiles,
          googleCalendarSyncEnabled: record.googleCalendarSyncEnabled,
          googleCalendarReminderMinutes: record.googleCalendarReminderMinutes,
          googleCalendarReminderMethod: record.googleCalendarReminderMethod,
          reminderOffsetsMinutes: record.reminderOffsetsMinutes,
          summaryTime: record.summaryTime,
          timezone: record.timezone,
          schemaVersion: 1,
          revision: record.revision,
          createdAt: current?.createdAt ? new Date(current.createdAt) : serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        return { ...record, id: 'preferences', createdAt: asIso(current?.createdAt) || new Date().toISOString(), updatedAt: new Date().toISOString() };
      });
    } catch (error) {
      throw mapError(error);
    }
  }

  async receipt(key) {
    const user = this.context();
    try {
      const snapshot = await getDocFromServer(this.reference('imports', key, user.uid));
      if (!snapshot.exists()) return null;
      const receipt = { ...snapshot.data(), id: snapshot.id, createdAt: asIso(snapshot.data().createdAt) };
      const message = await getDocFromServer(this.reference('messages', receipt.messageId, user.uid));
      return message.exists() && !message.data().deletedAt ? receipt : null;
    } catch (error) {
      throw mapError(error);
    }
  }

  async confirmImport(draft) {
    const user = this.context();
    const expectedKey = await sourceKey(user.uid, draft.semesterId, draft.courseId, draft.raw);
    if (!/^[a-f0-9]{64}$/.test(draft.key) || draft.key !== expectedKey) fail('VALIDATION_ERROR', '匯入識別與目前帳號不符。');
    const database = await this.load();
    const semester = database.semesters.find(item => item.id === draft.semesterId && !item.archived);
    if (!semester) fail('VALIDATION_ERROR', '請選擇有效學期。');
    const course = draft.courseId ? database.courses.find(item => item.id === draft.courseId && item.semesterId === draft.semesterId && !item.archived) : null;
    if (draft.courseId && !course) fail('VALIDATION_ERROR', '請選擇有效且同學期的課程。');
    const message = validate('messages', {
      id: draft.key, semesterId: draft.semesterId, courseId: draft.courseId || null,
      kind: draft.message.kind, title: draft.message.title, summary: draft.message.summary,
      publishedAt: draft.publishedAt || null, readAt: null, deletedAt: null,
      source: 'manual', createdVia: 'manual', sourceUrl: draft.sourceUrl, importId: draft.key
    }, database);
    const selected = draft.items.filter(item => item.selected);
    if (selected.length > 20) fail('VALIDATION_ERROR', '一次最多採用 20 個候選。');
    const rows = selected.map(item => {
      if (!item.evidenceText || !draft.raw.normalize('NFKC').includes(item.evidenceText.normalize('NFKC'))) fail('VALIDATION_ERROR', '候選原文依據不在原文中，請修正或改用手動新增。');
      return validate('items', {
        ...item, id: draft.key + '_' + String(item.index).padStart(2, '0'),
        semesterId: draft.semesterId, status: 'open', completedAt: null, deletedAt: null,
        source: 'manual', createdVia: 'manual', sourceUrl: draft.sourceUrl,
        sourceMessageId: draft.key, importId: draft.key, includeInCalendar: draft.includeInCalendar === true
      }, database);
    }).map(item => {
      delete item.selected;
      delete item.index;
      delete item.warning;
      delete item.needsReview;
      item.revision = 1;
      item.schemaVersion = 1;
      return item;
    });
    const receiptRef = this.reference('imports', draft.key, user.uid);
    const semesterRef = this.reference('semesters', draft.semesterId, user.uid);
    const courseRef = draft.courseId ? this.reference('courses', draft.courseId, user.uid) : null;
    const messageRef = this.reference('messages', draft.key, user.uid);
    try {
      return await runTransaction(this.firestore, async transaction => {
        const existingReceipt = await transaction.get(receiptRef);
        if (existingReceipt.exists()) {
          const existing = existingReceipt.data();
          const existingMessage = await transaction.get(messageRef);
          if (!existingMessage.exists()) fail('CONFLICT', '匯入記錄的郵件不存在，請重新整理後再試。');
          const mail = existingMessage.data();
          const semesterSnapshot = await transaction.get(semesterRef);
          const courseSnapshot = courseRef ? await transaction.get(courseRef) : null;
          if (!semesterSnapshot.exists() || semesterSnapshot.data().archived) fail('CONFLICT', '學期已不存在或封存，請重新載入。');
          if (courseRef && (!courseSnapshot.exists() || courseSnapshot.data().semesterId !== draft.semesterId || courseSnapshot.data().archived)) fail('CONFLICT', '課程已變更，請重新載入。');
          const existingIds = existing.confirmedItemIds || [];
          const [linkedItems, candidateItems] = await Promise.all([
            Promise.all(existingIds.map(id => transaction.get(this.reference('items', id, user.uid)))),
            Promise.all(rows.map(item => transaction.get(this.reference('items', item.id, user.uid))))
          ]);
          const addedItems = rows.filter((item, index) => !existingIds.includes(item.id) && !candidateItems[index].exists());
          const addedIds = addedItems.map(item => item.id);
          if (!mail.deletedAt && !addedItems.length) return { ...existing, id: existingReceipt.id, createdAt: asIso(existing.createdAt) };
          if (mail.deletedAt) transaction.update(messageRef, { deletedAt: null, revision: (mail.revision || 0) + 1, updatedAt: serverTimestamp() });
          linkedItems.forEach((snapshot, index) => {
            if (!snapshot.exists()) return;
            const item = snapshot.data();
            if (item.deletedAt || item.status === 'deleted') transaction.update(this.reference('items', existing.confirmedItemIds[index], user.uid), {
              deletedAt: null, status: 'open', completedAt: null,
              revision: (item.revision || 0) + 1, updatedAt: serverTimestamp()
            });
          });
          for (const item of addedItems) transaction.set(this.reference('items', item.id, user.uid), toFirestore('items', item, null));
          const confirmedItemIds = [...new Set([...existingIds, ...addedIds])];
          if (addedIds.length) transaction.update(receiptRef, { confirmedItemIds });
          return { ...existing, confirmedItemIds, id: existingReceipt.id, createdAt: asIso(existing.createdAt) };
        }
        const semesterSnapshot = await transaction.get(semesterRef);
        const courseSnapshot = courseRef ? await transaction.get(courseRef) : null;
        if (!semesterSnapshot.exists() || semesterSnapshot.data().archived) fail('CONFLICT', '學期已不存在或封存，請重新載入。');
        if (courseRef && (!courseSnapshot.exists() || courseSnapshot.data().semesterId !== draft.semesterId || courseSnapshot.data().archived)) fail('CONFLICT', '課程已變更，請重新載入。');
        const createdAt = new Date().toISOString();
        transaction.set(messageRef, toFirestore('messages', { ...message, id: draft.key }, null));
        for (const item of rows) transaction.set(this.reference('items', item.id, user.uid), toFirestore('items', item, null));
        const receipt = {
          sourceKey: draft.key,
          schemaVersion: 1,
          createdAt: serverTimestamp(),
          messageId: draft.key,
          confirmedItemIds: rows.map(item => item.id),
          aiUsed: draft.aiUsed === true,
          modelName: draft.aiUsed === true ? draft.modelName : null
        };
        transaction.set(receiptRef, receipt);
        return { ...receipt, id: draft.key, createdAt };
      });
    } catch (error) {
      throw mapError(error);
    }
  }
}

export async function createFirebaseClient(config, onUser) {
  if (!config?.apiKey || !config?.authDomain || !config?.projectId || !config?.appId) throw new AppError('FIREBASE_CONFIG', 'Firebase Web App 設定不完整。');
  try {
    const existing = getApps().find(item => item.name === 'project-b');
    const app = existing || initializeApp(config, 'project-b');
    const auth = getAuth(app);
    const firestore = getFirestore(app);
    const storage = config.storageBucket ? getStorage(app) : null;
    let calendarAccessToken = null;
    let calendarTokenUid = null;
    let calendarEventLink = null;
    await setPersistence(auth, browserLocalPersistence);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const repository = new FirebaseRepository(auth, firestore);
    const notifyUser = user => onUser(user ? {
      uid: user.uid,
      name: String(user.displayName || '同學').trim().slice(0, 80) || '同學',
      photoURL: user.photoURL || null,
      email: user.email || null,
      displayName: user.displayName || '同學',
      demo: false
    } : null);
    onAuthStateChanged(auth, notifyUser);
    const redirectResult = await getRedirectResult(auth);
    if (redirectResult?.user) notifyUser(redirectResult.user);
    return {
      repository,
      files: {
        available: !!storage,
        async list(courseId) {
          if (!storage) throw new AppError('STORAGE_NOT_CONFIGURED', 'Firebase Storage 尚未啟用；完成 Storage 設定後即可使用雲端檔案夾。');
          const user = auth.currentUser;
          if (!user) throw new AppError('AUTH_REQUIRED', '請先使用 Google 帳號登入。');
          const result = await listAll(ref(storage, `users/${user.uid}/courses/${courseId}/files`));
          return Promise.all(result.items.map(async object => ({
            path: object.fullPath,
            name: object.name,
            ...(await getMetadata(object))
          })));
        },
        async upload(courseId, file, onProgress = () => {}) {
          if (!storage) throw new AppError('STORAGE_NOT_CONFIGURED', 'Firebase Storage 尚未啟用；完成 Storage 設定後即可使用雲端檔案夾。');
          const user = auth.currentUser;
          if (!user) throw new AppError('AUTH_REQUIRED', '請先使用 Google 帳號登入。');
          if (!(file instanceof File) || file.size < 1 || file.size > 20 * 1024 * 1024) throw new AppError('FILE_SIZE', '請選擇 1 位元組至 20 MB 的檔案。');
          const name = [...file.name].map(character => character === '/' || character === '\\' || character.charCodeAt(0) < 32 ? '_' : character).join('').slice(0, 180) || '未命名檔案';
          const object = ref(storage, `users/${user.uid}/courses/${courseId}/files/${crypto.randomUUID()}/${name}`);
          const task = uploadBytesResumable(object, file, { contentType: file.type || 'application/octet-stream', customMetadata: { originalName: name } });
          await new Promise((resolve, reject) => {
            task.on('state_changed', snapshot => onProgress(snapshot.totalBytes ? snapshot.bytesTransferred / snapshot.totalBytes : 0), reject, resolve);
          });
          return { path: object.fullPath, name };
        },
        async download(path) {
          if (!storage) throw new AppError('STORAGE_NOT_CONFIGURED', 'Firebase Storage 尚未啟用。');
          const user = auth.currentUser;
          if (!user || !path.startsWith(`users/${user.uid}/courses/`)) throw new AppError('AUTH_REQUIRED', '無法存取其他帳號的檔案。');
          const object = ref(storage, path);
          const [bytes, metadata] = await Promise.all([getBytes(object, 20 * 1024 * 1024), getMetadata(object)]);
          return { bytes, name: metadata.customMetadata?.originalName || metadata.name, type: metadata.contentType || 'application/octet-stream' };
        },
        async remove(path) {
          if (!storage) throw new AppError('STORAGE_NOT_CONFIGURED', 'Firebase Storage 尚未啟用。');
          const user = auth.currentUser;
          if (!user || !path.startsWith(`users/${user.uid}/courses/`)) throw new AppError('AUTH_REQUIRED', '無法刪除其他帳號的檔案。');
          await deleteObject(ref(storage, path));
        }
      },
      async authorizeGmail() {
        const user = auth.currentUser;
        if (!user) throw new AppError('AUTH_REQUIRED', '請先使用 Google 帳號登入。');
        const gmailProvider = new GoogleAuthProvider();
        gmailProvider.addScope('https://www.googleapis.com/auth/gmail.readonly');
        gmailProvider.setCustomParameters({login_hint:user.email, prompt:'consent'});
        try {
          const result = await reauthenticateWithPopup(user, gmailProvider);
          const credential = GoogleAuthProvider.credentialFromResult(result);
          if (auth.currentUser?.uid !== user.uid || result.user.uid !== user.uid) throw Error('帳號已變更，請重新連線。');
          if (!credential?.accessToken) throw Error('未取得 Gmail 授權，請重新連線並同意唯讀權限。');
          return credential.accessToken;
        } catch(error) {
          if(error.code === 'auth/user-mismatch') throw Error('請選擇目前登入 Project B 的同一個 Google 帳號。');
          throw mapError(error);
        }
      },
      get googleCalendarConnected() { return !!calendarAccessToken && calendarTokenUid === auth.currentUser?.uid; },
      get lastGoogleCalendarEventLink() { return calendarEventLink; },
      async authorizeGoogleCalendar() {
        const user = auth.currentUser;
        if (!user) throw new AppError('AUTH_REQUIRED', '請先使用 Google 帳號登入。');
        const calendarProvider = new GoogleAuthProvider();
        calendarProvider.addScope('https://www.googleapis.com/auth/calendar.events.owned');
        calendarProvider.setCustomParameters({ login_hint: user.email, prompt: 'consent' });
        try {
          const result = await reauthenticateWithPopup(user, calendarProvider);
          const credential = GoogleAuthProvider.credentialFromResult(result);
          if (auth.currentUser?.uid !== user.uid || result.user.uid !== user.uid) throw Error('帳號已變更，請重新連線。');
          if (!credential?.accessToken) throw Error('未取得 Google 日曆授權，請重新連線並同意權限。');
          calendarAccessToken = credential.accessToken;
          calendarTokenUid = user.uid;
          return true;
        } catch (error) {
          if (error.code === 'auth/user-mismatch') throw Error('請選擇目前登入 Project B 的同一個 Google 帳號。');
          throw mapError(error);
        }
      },
      async syncGoogleCalendarItem(item, { courseName = '', reminderMinutes = 30, reminderMethod = 'popup' } = {}) {
        const user = auth.currentUser;
        if (!user || !calendarAccessToken || calendarTokenUid !== user.uid) throw new AppError('CALENDAR_AUTH_REQUIRED', '請先在個人設定連結 Google 日曆，再重新保存此事項。');
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${user.uid}:${item.id}`));
        const eventId = item.googleCalendarEventId || [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
        let start, end;
        if (item.date && item.dueTime) {
          const offsetDateTime = `${item.date}T${item.dueTime}:00+08:00`;
          const endInstant = new Date(Date.parse(offsetDateTime) + 30 * 60_000 + 8 * 60 * 60_000);
          const pad = value => String(value).padStart(2, '0');
          const endDateTime = item.endTime ? `${item.date}T${item.endTime}:00+08:00` : `${endInstant.getUTCFullYear()}-${pad(endInstant.getUTCMonth() + 1)}-${pad(endInstant.getUTCDate())}T${pad(endInstant.getUTCHours())}:${pad(endInstant.getUTCMinutes())}:00+08:00`;
          start = { dateTime: offsetDateTime, timeZone: 'Asia/Taipei' };
          end = { dateTime: endDateTime, timeZone: 'Asia/Taipei' };
        } else if (item.date) {
          const [year, month, day] = item.date.split('-').map(Number);
          const next = new Date(Date.UTC(year, month - 1, day + 1));
          start = { date: item.date };
          end = { date: next.toISOString().slice(0, 10) };
        } else {
          throw new AppError('CALENDAR_DATE_REQUIRED', '未排程事項不能同步至 Google 日曆；請先設定日期。');
        }
        const minutes = reminderMinutes === null || reminderMinutes === undefined ? 30 : Number(reminderMinutes);
        const body = {
          id: eventId,
          status: 'confirmed',
          summary: item.title,
          description: [courseName && `課程：${courseName}`, item.kind === 'exam' ? '類型：考試' : '類型：作業', item.notes, '由 Project B 同步'].filter(Boolean).join('\n'),
          start, end,
          reminders: { useDefault: false, overrides: minutes > 0 ? [{ method: reminderMethod === 'email' ? 'email' : 'popup', minutes }] : [] },
          extendedProperties: { private: { projectBItemId: item.id, projectBUserId: user.uid } }
        };
        const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events/${eventId}`;
        const request = async (target, method, payload, allowedStatuses = []) => {
          const response = await fetch(target, { method, headers: { Authorization: `Bearer ${calendarAccessToken}`, 'Content-Type': 'application/json' }, ...(payload ? { body: JSON.stringify(payload) } : {}) });
          if (response.status === 401) { calendarAccessToken = null; calendarTokenUid = null; throw new AppError('CALENDAR_TOKEN_EXPIRED', 'Google 日曆授權已過期，請重新連結後再保存。'); }
          if (!response.ok && !allowedStatuses.includes(response.status)) {
            const detail = await response.json().catch(() => ({}));
            if (detail.error?.message?.includes('disabled') || detail.error?.message?.includes('not been used')) throw new AppError('CALENDAR_API_DISABLED', 'porjectb 尚未啟用 Google Calendar API。');
            throw new AppError('CALENDAR_API_ERROR', detail.error?.message || `Google 日曆同步失敗（HTTP ${response.status}）。`);
          }
          return response;
        };
        const { id: ignoredId, ...patchBody } = body;
        let response = await request(url, 'PATCH', patchBody, [404]);
        if (response.status === 404) {
          response = await request('https://www.googleapis.com/calendar/v3/calendars/primary/events', 'POST', body, [409]);
          if (response.status === 409) await request(url, 'PATCH', patchBody);
        }
        const verified = await request(url, 'GET');
        const event = await verified.json();
        if (event.id !== eventId || event.status !== 'confirmed') throw new AppError('CALENDAR_VERIFY_FAILED', 'Google 日曆事件尚未確認成功，請重新同步。');
        calendarEventLink = typeof event.htmlLink === 'string' && event.htmlLink.startsWith('https://www.google.com/calendar/event?') ? event.htmlLink : null;
        return eventId;
      },
      async removeGoogleCalendarItem(eventId) {
        const user = auth.currentUser;
        if (!user || !calendarAccessToken || calendarTokenUid !== user.uid) throw new AppError('CALENDAR_AUTH_REQUIRED', '請先在個人設定重新連結 Google 日曆。');
        const response = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${calendarAccessToken}` } });
        if (response.status === 404 || response.status === 410) return;
        if (response.status === 401) { calendarAccessToken = null; calendarTokenUid = null; throw new AppError('CALENDAR_TOKEN_EXPIRED', 'Google 日曆授權已過期，請重新連結。'); }
        if (!response.ok) throw new AppError('CALENDAR_API_ERROR', `Google 日曆刪除失敗（HTTP ${response.status}）。`);
      },
      async signIn() {
        try {
          const result = await signInWithPopup(auth, provider);
          notifyUser(result.user);
        } catch (error) {
          if (error?.code === 'auth/popup-blocked') {
            await signInWithRedirect(auth, provider);
            return;
          }
          throw mapError(error);
        }
      },
      async signOut() {
        await firebaseSignOut(auth);
      }
    };
  } catch (error) {
    throw mapError(error);
  }
}
