import indexedDBService from './indexed-db.js';

const BASE_URL = 'https://story-api.dicoding.dev/v1';

const VAPID_PUBLIC_KEY = 'BCCs2eonMI-6H2ctvFaWg-UYdDv387Vno_bzUzALpB442r2lCnsHmtrx8biyPi_E-1fSGABK_Qs_GlvPoJJqxbk';

class ApiDataSource {
  static async register({ name, email, password }) {
    try {
      const response = await fetch(`${BASE_URL}/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name, email, password }),
      });

      const responseJson = await response.json();

      if (!response.ok) {
        throw new Error(responseJson.message);
      }

      return responseJson;
    } catch (error) {
      console.error('Register error:', error);
      throw error;
    }
  }

  static async login({ email, password }) {
    try {
      const response = await fetch(`${BASE_URL}/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });

      const responseJson = await response.json();

      if (!response.ok) {
        throw new Error(responseJson.message);
      }

      // Simpan token dan user info
      if (responseJson.loginResult) {
        localStorage.setItem('token', responseJson.loginResult.token);
        localStorage.setItem('user', JSON.stringify({
          name: responseJson.loginResult.name,
          userId: responseJson.loginResult.userId
        }));
      }

      return responseJson;
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  }

  static async addStory({ description, photo, lat, lon }) {
    const token = localStorage.getItem('token');
    
    try {
      const formData = new FormData();
      formData.append('description', description);
      formData.append('photo', photo);
      
      if (lat !== undefined && lon !== undefined) {
        formData.append('lat', lat.toString());
        formData.append('lon', lon.toString());
      }

      let endpoint = `${BASE_URL}/stories`;
      let headers = {};

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      } else {
        endpoint = `${BASE_URL}/stories/guest`;
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: formData,
      });

      const responseJson = await response.json();

      if (!response.ok) {
        throw new Error(responseJson.message);
      }

      // Trigger push notification untuk user sendiri
      if (token && responseJson.data) {
        this.triggerPushNotification({
          title: 'Story Berhasil Dibuat!',
          body: `Story "${description.substring(0, 50)}${description.length > 50 ? '...' : ''}" berhasil dipublikasikan`,
          storyId: responseJson.data.id
        }).catch(err => console.log('Push notification trigger failed:', err));
      }

      return responseJson;
    } catch (error) {
      console.error('Add story error:', error);
      
      // Jika online tapi gagal, simpan ke offline storage
      if (navigator.onLine) {
        try {
          const offlineStory = await indexedDBService.saveOfflineStory({
            description,
            photo,
            lat,
            lon
          });
          
          return {
            error: false,
            message: 'Story saved offline and will be synced later',
            data: { offline: true, id: offlineStory.id }
          };
        } catch (offlineError) {
          console.error('Failed to save offline:', offlineError);
          throw error;
        }
      } else {
        // Jika offline, simpan ke offline storage
        const offlineStory = await indexedDBService.saveOfflineStory({
          description,
          photo,
          lat,
          lon
        });
        
        return {
          error: false,
          message: 'Story saved offline and will be synced when online',
          data: { offline: true, id: offlineStory.id }
        };
      }
    }
  }

  static async getAllStories({ page = 1, size = 20, location = 0 } = {}) {
    const token = localStorage.getItem('token');
    
    try {
      const url = new URL(`${BASE_URL}/stories`);
      url.searchParams.append('page', page);
      url.searchParams.append('size', size);
      url.searchParams.append('location', location);

      const headers = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await fetch(url, {
        method: 'GET',
        headers,
      });

      const responseJson = await response.json();

      if (!response.ok) {
        throw new Error(responseJson.message);
      }

      // PERBAIKI: Handle gambar dengan benar sebelum menyimpan ke IndexedDB
      const storiesWithFixedImages = responseJson.listStory?.map(story => ({
        ...story,
        photoUrl: this.fixImageUrl(story.photoUrl)
      })) || [];

      // Simpan stories ke IndexedDB untuk offline access
      if (storiesWithFixedImages.length > 0) {
        try {
          for (const story of storiesWithFixedImages) {
            await indexedDBService.saveStory(story);
          }
          console.log(`✅ Saved ${storiesWithFixedImages.length} stories to IndexedDB`);
        } catch (dbError) {
          console.error('Failed to save stories to IndexedDB:', dbError);
        }
      }

      return {
        ...responseJson,
        listStory: storiesWithFixedImages
      };
    } catch (error) {
      console.error('Get all stories error:', error);
      
      // Jika offline, coba ambil dari IndexedDB
      if (!navigator.onLine) {
        try {
          const offlineStories = await indexedDBService.getAllStories();
          console.log('Using offline stories:', offlineStories.length);
          
          // Fix image URLs untuk offline stories
          const fixedOfflineStories = offlineStories.map(story => ({
            ...story,
            photoUrl: this.fixImageUrl(story.photoUrl)
          }));
          
          return {
            error: false,
            message: 'Stories loaded from offline storage',
            listStory: fixedOfflineStories
          };
        } catch (offlineError) {
          console.error('Failed to get offline stories:', offlineError);
          throw error;
        }
      }
      
      throw error;
    }
  }

  static async getStoryDetail(id) {
    const token = localStorage.getItem('token');
    
    try {
      const headers = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await fetch(`${BASE_URL}/stories/${id}`, {
        method: 'GET',
        headers,
      });

      const responseJson = await response.json();

      if (!response.ok) {
        throw new Error(responseJson.message);
      }

      // Fix image URL untuk story detail
      if (responseJson.story) {
        responseJson.story.photoUrl = this.fixImageUrl(responseJson.story.photoUrl);
      }

      return responseJson;
    } catch (error) {
      console.error('Get story detail error:', error);
      throw error;
    }
  }

  // ===== PUSH NOTIFICATION METHODS =====

  static async subscribeToPushNotifications() {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        throw new Error('Push notifications are not supported');
      }

      const token = localStorage.getItem('token');
      if (!token) {
        throw new Error('User not authenticated');
      }

      // Register service worker
      const registration = await navigator.serviceWorker.ready;

      // Subscribe to push notifications
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: this.urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
      });

      // Send subscription to server
      const response = await fetch(`${BASE_URL}/notifications/subscribe`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(subscription)
      });

      const responseJson = await response.json();

      if (!response.ok) {
        throw new Error(responseJson.message);
      }

      // Simpan status subscription
      localStorage.setItem('pushSubscribed', 'true');

      return responseJson;
    } catch (error) {
      console.error('Subscribe to push notifications error:', error);
      throw error;
    }
  }

  static async unsubscribeFromPushNotifications() {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        return { error: false, message: 'No subscription found' };
      }

      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();

      if (!subscription) {
        localStorage.removeItem('pushSubscribed');
        return { error: false, message: 'No active subscription' };
      }

      // Unsubscribe locally
      await subscription.unsubscribe();

      // Send unsubscribe to server
      const response = await fetch(`${BASE_URL}/notifications/subscribe`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          endpoint: subscription.endpoint
        })
      });

      const responseJson = await response.json();

      if (!response.ok) {
        console.warn('Server unsubscribe failed, but local unsubscribe completed');
      }

      // Hapus status subscription
      localStorage.removeItem('pushSubscribed');

      return responseJson;
    } catch (error) {
      console.error('Unsubscribe from push notifications error:', error);
      localStorage.removeItem('pushSubscribed');
      throw error;
    }
  }

  static async getPushNotificationStatus() {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        return {
          supported: false,
          permission: 'denied',
          subscribed: false
        };
      }

      const permission = await Notification.permission;
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      const isSubscribed = !!(subscription && localStorage.getItem('pushSubscribed'));

      return {
        supported: true,
        permission,
        subscribed: isSubscribed,
        subscription
      };
    } catch (error) {
      console.error('Get push notification status error:', error);
      return {
        supported: false,
        permission: 'denied',
        subscribed: false
      };
    }
  }

  // Trigger push notification untuk story baru
  static async triggerPushNotification(notificationData) {
    try {
      if ('serviceWorker' in navigator && 'PushManager' in window) {
        const registration = await navigator.serviceWorker.ready;
        
        // Kirim message ke service worker untuk menampilkan notification
        registration.active?.postMessage({
          type: 'SHOW_NOTIFICATION',
          data: notificationData
        });
      }
    } catch (error) {
      console.error('Trigger push notification error:', error);
    }
  }

  // ===== SYNC OFFLINE DATA =====

  static async syncOfflineData() {
    try {
      console.log('🔄 Starting offline data sync...');
      
      const unsyncedStories = await indexedDBService.getUnsyncedStories();
      console.log(`Found ${unsyncedStories.length} stories to sync`);

      if (unsyncedStories.length === 0) {
        return { success: 0, failed: 0, total: 0 };
      }

      let successCount = 0;
      let failedCount = 0;

      for (const story of unsyncedStories) {
        try {
          await this.addStory({
            description: story.description,
            photo: story.photoBase64 ? await this.base64ToFile(story.photoBase64) : null,
            lat: story.lat,
            lon: story.lon
          });

          // Mark as synced
          await indexedDBService.markStoryAsSynced(story.id, `synced_${Date.now()}`);
          successCount++;
        } catch (error) {
          console.error(`Failed to sync story ${story.id}:`, error);
          failedCount++;
        }
      }

      console.log(`✅ Sync completed: ${successCount} success, ${failedCount} failed`);
      return { success: successCount, failed: failedCount, total: unsyncedStories.length };
    } catch (error) {
      console.error('Sync offline data error:', error);
      throw error;
    }
  }

  // ===== HELPER METHODS =====

  static urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
      .replace(/\-/g, '+')
      .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  static async base64ToFile(base64Data, filename = 'photo.jpg') {
    try {
      const response = await fetch(base64Data);
      const blob = await response.blob();
      return new File([blob], filename, { type: 'image/jpeg' });
    } catch (error) {
      console.error('Error converting base64 to file:', error);
      throw error;
    }
  }

  // PERBAIKAN UTAMA: Method untuk memperbaiki URL gambar
  static fixImageUrl(photoUrl) {
    if (!photoUrl) {
      return this.createPlaceholderImage('#95a5a6', 'No Image');
    }
    
    // Jika URL sudah lengkap, gunakan langsung
    if (photoUrl.startsWith('http')) {
      return photoUrl;
    }
    
    // Jika URL relatif (dimulai dengan /), tambahkan base URL Dicoding
    if (photoUrl.startsWith('/')) {
      return `https://story-api.dicoding.dev${photoUrl}`;
    }
    
    // Jika URL dari API sudah mengandung domain, gunakan langsung
    if (photoUrl.includes('story-api.dicoding.dev')) {
      return photoUrl;
    }
    
    // Jika hanya filename tanpa path, tambahkan path images
    if (photoUrl && !photoUrl.includes('/') && photoUrl.includes('photos-')) {
      return `https://story-api.dicoding.dev/images/stories/${photoUrl}`;
    }
    
    // Untuk kasus lainnya, return placeholder
    return this.createPlaceholderImage('#95a5a6', 'Image Not Available');
  }

  // Helper untuk membuat placeholder image
  static createPlaceholderImage(color, text) {
    const svg = `
      <svg width="400" height="300" xmlns="http://www.w3.org/2000/svg">
        <rect width="100%" height="100%" fill="${color}"/>
        <text x="50%" y="50%" font-family="Arial" font-size="16" fill="white" text-anchor="middle" dy=".3em">${text}</text>
      </svg>
    `;
    return `data:image/svg+xml;base64,${btoa(svg)}`;
  }

  // Helper untuk handle gambar yang tidak tersedia (untuk kompatibilitas)
  static getSafeImageUrl(photoUrl) {
    return this.fixImageUrl(photoUrl);
  }

  static getToken() {
    return localStorage.getItem('token');
  }

  static getUser() {
    const userStr = localStorage.getItem('user');
    return userStr ? JSON.parse(userStr) : null;
  }

  static isLoggedIn() {
    return !!localStorage.getItem('token');
  }

  static logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('pushSubscribed');
  }
}

export default ApiDataSource;