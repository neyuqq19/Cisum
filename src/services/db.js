import { openDB } from 'idb';

const DB_NAME = 'cisum_music_db';
const DB_VERSION = 1;

let dbPromise = null;

// Khởi tạo Database IndexedDB (singleton)
export function getDb() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        // Bảng lưu trữ playlist
        if (!db.objectStoreNames.contains('playlists')) {
          db.createObjectStore('playlists', { keyPath: 'id' });
        }
        // Bảng lưu trữ bài hát cá nhân / đã thêm
        if (!db.objectStoreNames.contains('tracks')) {
          db.createObjectStore('tracks', { keyPath: 'id' });
        }
        // Bảng cài đặt / lịch sử
        if (!db.objectStoreNames.contains('metadata')) {
          db.createObjectStore('metadata', { keyPath: 'key' });
        }
      }
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

// Dữ liệu bài hát mẫu khởi tạo ban đầu (chất lượng cao từ YouTube)
export const INITIAL_TRACKS = [
  {
    id: 'vTJdVE_gjI0',
    title: 'Đen x JustaTee - Đi Về Nhà',
    artist: 'Đen Vâu Official',
    duration: 206,
    durationStr: '3:26',
    thumbnail: 'https://i.ytimg.com/vi/vTJdVE_gjI0/hq720.jpg',
    url: 'https://www.youtube.com/watch?v=vTJdVE_gjI0'
  },
  {
    id: 'psZ1g9fMfeo',
    title: 'CHÚNG TA CỦA HIỆN TẠI',
    artist: 'Sơn Tùng M-TP',
    duration: 303,
    durationStr: '5:03',
    thumbnail: 'https://i.ytimg.com/vi/psZ1g9fMfeo/hq720.jpg',
    url: 'https://www.youtube.com/watch?v=psZ1g9fMfeo'
  },
  {
    id: 'aT6Wk_K8a_Q',
    title: 'Nấu Ăn Cho Em',
    artist: 'Đen ft. PiaLinh',
    duration: 254,
    durationStr: '4:14',
    thumbnail: 'https://i.ytimg.com/vi/aT6Wk_K8a_Q/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=aT6Wk_K8a_Q'
  },
  {
    id: 'jfKfPfyJRdk',
    title: 'lofi hip hop radio - beats to relax/study to',
    artist: 'Lofi Girl',
    duration: 180,
    durationStr: '3:00',
    thumbnail: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk'
  },
  {
    id: '3JZ_D3ELwOQ',
    title: 'Berlin Chillout Lounge & Coffee House Music',
    artist: 'Café de Paris',
    duration: 240,
    durationStr: '4:00',
    thumbnail: 'https://i.ytimg.com/vi/3JZ_D3ELwOQ/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=3JZ_D3ELwOQ'
  },
  {
    id: 'fJ9rUzIMcZQ',
    title: 'Bohemian Rhapsody',
    artist: 'Queen',
    duration: 359,
    durationStr: '5:59',
    thumbnail: 'https://i.ytimg.com/vi/fJ9rUzIMcZQ/hqdefault.jpg',
    url: 'https://www.youtube.com/watch?v=fJ9rUzIMcZQ'
  }
];

// Danh sách playlist mặc định ban đầu
export const DEFAULT_PLAYLISTS = [
  {
    id: 'liked-songs',
    name: 'Bài hát đã thích',
    description: 'Tất cả bài hát bạn đã yêu thích',
    coverUrl: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=400&auto=format&fit=crop&q=80',
    trackIds: ['vTJdVE_gjI0', 'psZ1g9fMfeo', 'aT6Wk_K8a_Q'],
    isSystem: true,
    createdAt: Date.now()
  },
  {
    id: 'vpop-hits',
    name: 'V-Pop Yêu Thích',
    description: 'Tuyển tập những bài hát V-Pop cảm xúc và thịnh hành nhất',
    coverUrl: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=400&auto=format&fit=crop&q=80',
    trackIds: ['vTJdVE_gjI0', 'psZ1g9fMfeo', 'aT6Wk_K8a_Q'],
    isSystem: false,
    createdAt: Date.now() - 86400000
  },
  {
    id: 'chill-lofi',
    name: 'Lofi Chill ban đêm',
    description: 'Giai điệu êm dịu giúp thư giãn, tập trung làm việc và học tập',
    coverUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=400&auto=format&fit=crop&q=80',
    trackIds: ['jfKfPfyJRdk', '3JZ_D3ELwOQ'],
    isSystem: false,
    createdAt: Date.now() - 172800000
  }
];

// Khởi tạo dữ liệu ban đầu vào IndexedDB nếu chưa có
export async function initializeDb() {
  const db = await getDb();
  
  // Kiểm tra nếu chưa có playlist nào
  const allPlaylists = await db.getAll('playlists');
  if (allPlaylists.length === 0) {
    for (const pl of DEFAULT_PLAYLISTS) {
      await db.put('playlists', pl);
    }
  }

  // Khởi tạo các bài hát ban đầu
  for (const track of INITIAL_TRACKS) {
    const existing = await db.get('tracks', track.id);
    if (!existing) {
      await db.put('tracks', track);
    }
  }

  return true;
}

// Thao tác Playlist
export async function getAllPlaylists() {
  const db = await getDb();
  return db.getAll('playlists');
}

export async function savePlaylist(playlist) {
  const db = await getDb();
  return db.put('playlists', playlist);
}

export async function savePlaylistsBatch(playlists = []) {
  if (!playlists.length) return;
  const db = await getDb();
  const tx = db.transaction('playlists', 'readwrite');
  await Promise.all([
    ...playlists.map((playlist) => tx.store.put(playlist)),
    tx.done
  ]);
}

export async function deletePlaylist(id) {
  const db = await getDb();
  return db.delete('playlists', id);
}

// Thao tác Bài hát
export async function getAllTracks() {
  const db = await getDb();
  return db.getAll('tracks');
}

export async function getTrackById(id) {
  const db = await getDb();
  return db.get('tracks', id);
}

export async function saveTrack(track) {
  const db = await getDb();
  return db.put('tracks', track);
}

export async function saveTracksBatch(tracks = []) {
  if (!tracks.length) return;
  const db = await getDb();
  const tx = db.transaction('tracks', 'readwrite');
  await Promise.all([
    ...tracks.map((track) => tx.store.put(track)),
    tx.done
  ]);
}

export async function deleteTrack(id) {
  const db = await getDb();
  return db.delete('tracks', id);
}
