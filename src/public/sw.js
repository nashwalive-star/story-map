// Version untuk cache management
const CACHE_NAME = 'story-map-v3.0.1';
const DYNAMIC_CACHE = 'story-map-dynamic-v3.0.1';

// Assets yang akan di-cache saat install
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/styles/styles.css',
  '/scripts/index.js',
  '/scripts/app.js',
  '/scripts/utils/config.js',
  '/scripts/utils/index.js',
  '/scripts/routes/routes.js',
  '/scripts/routes/url-parser.js',
  '/scripts/data/api.js',
  '/scripts/data/indexed-db.js',
  '/scripts/pages/home/home-page.js',
  '/scripts/pages/about/about-page.js',
  '/scripts/pages/auth/login-page.js',
  '/scripts/pages/auth/register-page.js',
  '/scripts/pages/stories/add-story-page.js',
  '/images/logo.png',
  '/favicon.png',
  '/manifest.json'
];

// Install Service Worker - Cache static assets
self.addEventListener('install', (event) => {
  console.log('Service Worker: Installing...');
  
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('Service Worker: Caching static assets');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => {
        console.log('Service Worker: Install completed');
        return self.skipWaiting();
      })
      .catch((error) => {
        console.error('Service Worker: Install failed', error);
      })
  );
});

// Activate Service Worker - Clean up old caches
self.addEventListener('activate', (event) => {
  console.log('Service Worker: Activating...');
  
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME && cache !== DYNAMIC_CACHE) {
            console.log('Service Worker: Deleting old cache', cache);
            return caches.delete(cache);
          }
        })
      );
    }).then(() => {
      console.log('Service Worker: Activated');
      return self.clients.claim();
    })
  );
});

// Fetch Event - Strategi caching untuk berbagai tipe resource
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Handle API requests dengan Network-First strategy
  if (url.href.includes('story-api.dicoding.dev') && !url.href.includes('/images/')) {
    event.respondWith(handleApiRequest(request));
    return;
  }

  // Handle images dari Dicoding API dengan Cache-First strategy
  if (url.href.includes('story-api.dicoding.dev/images/')) {
    event.respondWith(handleImageRequest(request));
    return;
  }

  // Handle HTML pages dengan Network-First strategy
  if (request.destination === 'document' || request.headers.get('Accept')?.includes('text/html')) {
    event.respondWith(handleHtmlRequest(request));
    return;
  }

  // Handle static assets dengan Cache-First strategy
  if (isStaticAsset(request)) {
    event.respondWith(handleStaticAsset(request));
    return;
  }

  // Untuk request lainnya, biarkan browser handle
});

// Strategy untuk images dari Dicoding API (Cache-First dengan fallback)
async function handleImageRequest(request) {
  try {
    // Coba dari cache dulu
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }

    // Jika tidak ada di cache, fetch dari network
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok) {
      // Cache response gambar yang berhasil
      const cache = await caches.open(DYNAMIC_CACHE);
      cache.put(request, networkResponse.clone()).catch(err => 
        console.log('Failed to cache image (non-critical):', err)
      );
    }
    
    return networkResponse;
  } catch (error) {
    console.log('Image fetch failed, returning placeholder:', request.url);
    
    // Return placeholder image jika gagal
    return createPlaceholderResponse();
  }
}

// Strategy untuk HTML pages (Network-First)
async function handleHtmlRequest(request) {
  try {
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, networkResponse.clone()).catch(err => 
        console.log('Failed to cache HTML (non-critical):', err)
      );
      return networkResponse;
    }
    throw new Error('Network response not ok');
  } catch (error) {
    console.log('Network failed for HTML, trying cache...');
    
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    
    // Fallback ke index.html untuk SPA routing
    return caches.match('/index.html');
  }
}

// Strategy untuk API requests (Network-First)
async function handleApiRequest(request) {
  const cache = await caches.open(DYNAMIC_CACHE);
  
  try {
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok) {
      // Cache response API yang berhasil
      await cache.put(request, networkResponse.clone());
      return networkResponse;
    }
    throw new Error('Network response not ok');
  } catch (error) {
    console.log('Network failed for API, trying cache...');
    
    const cachedResponse = await cache.match(request);
    if (cachedResponse) {
      console.log('Serving API response from cache');
      return cachedResponse;
    }

    // Return offline fallback untuk API
    return new Response(
      JSON.stringify({ 
        error: false,
        message: "You're offline. Please check your connection.",
        listStory: []
      }),
      { 
        status: 200,
        headers: { 
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache'
        }
      }
    );
  }
}

// Strategy untuk static assets (Cache-First)
async function handleStaticAsset(request) {
  const cachedResponse = await caches.match(request);
  if (cachedResponse) {
    return cachedResponse;
  }

  try {
    const networkResponse = await fetch(request);
    if (networkResponse.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, networkResponse.clone()).catch(err =>
        console.log('Failed to cache static asset (non-critical):', err)
      );
    }
    return networkResponse;
  } catch (error) {
    console.log('Failed to fetch static asset:', request.url);
    
    // Untuk images, return placeholder
    if (request.destination === 'image') {
      return createPlaceholderResponse();
    }
    
    throw error;
  }
}

// Helper function untuk membuat placeholder image response
function createPlaceholderResponse() {
  const svgString = `
    <svg width="400" height="300" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#95a5a6"/>
      <text x="50%" y="50%" font-family="Arial" font-size="16" fill="white" text-anchor="middle" dy=".3em">Image Not Available</text>
    </svg>
  `;
  
  return new Response(svgString, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'no-cache'
    }
  });
}

// Helper functions
function isStaticAsset(request) {
  return request.url.startsWith(self.location.origin) &&
         (request.destination === 'style' ||
          request.destination === 'script' ||
          request.destination === 'image' ||
          request.destination === 'font' ||
          request.url.includes('.css') ||
          request.url.includes('.js') ||
          request.url.includes('.png') ||
          request.url.includes('.jpg') ||
          request.url.includes('.svg'));
}

// ===== PUSH NOTIFICATION HANDLING =====

// Push Notification Event
self.addEventListener('push', (event) => {
  console.log('Service Worker: Push Received');

  let data = {
    title: 'Story Map',
    body: 'Cerita baru berhasil ditambahkan!',
    icon: '/images/logo.png',
    badge: '/images/logo.png'
  };
  
  try {
    if (event.data) {
      const eventData = event.data.json();
      data = { ...data, ...eventData };
    }
  } catch (error) {
    console.log('Using default push notification data');
  }

  const options = {
    body: data.body,
    icon: data.icon,
    badge: data.badge,
    vibrate: [100, 50, 100],
    data: {
      url: data.url || '/',
      storyId: data.storyId,
      timestamp: new Date().toISOString()
    },
    actions: [
      {
        action: 'open',
        title: 'Buka Aplikasi'
      },
      {
        action: 'dismiss',
        title: 'Tutup'
      }
    ],
    tag: 'story-notification',
    renotify: true
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
      .then(() => console.log('Notification shown successfully'))
      .catch(err => console.error('Failed to show notification:', err))
  );
});

// Notification Click Event
self.addEventListener('notificationclick', (event) => {
  console.log('Service Worker: Notification click Received', event.action);

  event.notification.close();

  const urlToOpen = event.notification.data.url || '/';

  if (event.action === 'open' || event.action === '') {
    event.waitUntil(
      clients.matchAll({ 
        type: 'window',
        includeUncontrolled: true 
      }).then((windowClients) => {
        // Cari window yang sudah terbuka
        for (const client of windowClients) {
          if (client.url.includes(self.location.origin) && 'focus' in client) {
            return client.focus();
          }
        }
        
        // Jika tidak ada window yang terbuka, buka baru
        if (clients.openWindow) {
          return clients.openWindow(urlToOpen);
        }
      })
    );
  }
});

// ===== BACKGROUND SYNC =====

// Background Sync untuk data offline
self.addEventListener('sync', (event) => {
  console.log('Service Worker: Background sync triggered', event.tag);

  if (event.tag === 'sync-offline-stories') {
    event.waitUntil(
      syncOfflineStories()
        .then(() => console.log('Background sync completed'))
        .catch(err => console.error('Background sync failed:', err))
    );
  }
});

// Sync offline stories ketika online kembali
async function syncOfflineStories() {
  console.log('🔄 Starting offline stories sync from Service Worker...');
  
  try {
    // Dapatkan token dari client
    const token = await getTokenFromClient();
    if (!token) {
      console.log('No token available for sync');
      return;
    }

    // Dapatkan unsynced stories dari client
    const unsyncedStories = await getUnsyncedStoriesFromClient();
    console.log(`Found ${unsyncedStories.length} stories to sync`);

    for (const story of unsyncedStories) {
      try {
        const formData = new FormData();
        formData.append('description', story.description);
        
        // Handle photo - convert base64 back to blob
        if (story.photoBase64) {
          const blob = await base64ToBlob(story.photoBase64);
          formData.append('photo', blob, 'story-photo.jpg');
        }
        
        if (story.lat && story.lon) {
          formData.append('lat', story.lat.toString());
          formData.append('lon', story.lon.toString());
        }

        const response = await fetch('https://story-api.dicoding.dev/v1/stories', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`
          },
          body: formData
        });

        if (response.ok) {
          const result = await response.json();
          // Kirim message ke client untuk update status sync
          await notifyClient('STORY_SYNC_SUCCESS', {
            offlineId: story.id,
            serverId: result.data ? result.data.id : 'unknown'
          });
          console.log(`✅ Successfully synced story: ${story.id}`);
        } else {
          console.error(`❌ Failed to sync story ${story.id}:`, response.status);
          await notifyClient('STORY_SYNC_FAILED', {
            offlineId: story.id,
            error: `HTTP ${response.status}`
          });
        }
      } catch (error) {
        console.error(`❌ Error syncing story ${story.id}:`, error);
        await notifyClient('STORY_SYNC_FAILED', {
          offlineId: story.id,
          error: error.message
        });
      }
    }
    
    console.log('✅ Offline stories sync completed');
  } catch (error) {
    console.error('❌ Error in syncOfflineStories:', error);
  }
}

// Helper function untuk mendapatkan token dari client
async function getTokenFromClient() {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    
    channel.port1.onmessage = (event) => {
      if (event.data && event.data.type === 'TOKEN_RESPONSE') {
        resolve(event.data.token);
      } else {
        resolve(null);
      }
    };

    // Broadcast ke semua clients
    self.clients.matchAll().then((clients) => {
      if (clients.length === 0) {
        resolve(null);
        return;
      }
      
      clients.forEach((client) => {
        client.postMessage({
          type: 'GET_TOKEN'
        }, [channel.port2]);
      });
    });
  });
}

// Helper function untuk mendapatkan unsynced stories dari client
async function getUnsyncedStoriesFromClient() {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    
    channel.port1.onmessage = (event) => {
      if (event.data && event.data.type === 'UNSYNCED_STORIES_RESPONSE') {
        resolve(event.data.stories || []);
      } else {
        resolve([]);
      }
    };

    self.clients.matchAll().then((clients) => {
      if (clients.length === 0) {
        resolve([]);
        return;
      }
      
      clients.forEach((client) => {
        client.postMessage({
          type: 'GET_UNSYNCED_STORIES'
        }, [channel.port2]);
      });
    });
  });
}

// Helper function untuk notify client
async function notifyClient(type, data) {
  const clients = await self.clients.matchAll();
  clients.forEach((client) => {
    client.postMessage({
      type,
      data
    });
  });
}

// Helper function untuk convert base64 to blob
async function base64ToBlob(base64Data) {
  try {
    // Remove data URL prefix jika ada
    const base64 = base64Data.replace(/^data:image\/\w+;base64,/, '');
    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    
    for (let i = 0; i <binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    
    return new Blob([bytes], { type: 'image/jpeg' });
  } catch (error) {
    console.error('Error converting base64 to blob:', error);
    throw error;
  }
}

// ===== MESSAGE HANDLING =====

// Handle messages dari main thread
self.addEventListener('message', (event) => {
  console.log('Service Worker: Message received', event.data);
  
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

console.log('Service Worker: Loaded successfully - v3.0.1');