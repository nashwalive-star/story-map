// src/data/indexed-db.js
const DB_NAME = 'StoryMapDB';
const DB_VERSION = 9; // PASTIKAN VERSION SAMA DENGAN YANG DIPAKAI
const STORE_NAMES = {
  STORIES: 'stories',
  OFFLINE_STORIES: 'offline_stories',
  SYNC_QUEUE: 'sync_queue',
  SETTINGS: 'settings'
};

class IndexedDBService {
  constructor() {
    this.db = null;
    this.initialized = false;
  }

  async init() {
    if (this.initialized && this.db) {
      return this.db;
    }

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => {
        console.error('❌ IndexedDB open error:', request.error);
        reject(request.error);
      };
      
      request.onsuccess = () => {
        this.db = request.result;
        this.db.onerror = (event) => {
          console.error('Database error:', event.target.error);
        };
        this.initialized = true;
        console.log('✅ IndexedDB initialized successfully with version', DB_VERSION);
        resolve(this.db);
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        console.log(`🔄 Upgrading IndexedDB to version ${DB_VERSION}`);

        // Hapus semua store yang ada dan buat ulang jika perlu
        if (event.oldVersion < 9) {
          const storeNames = Array.from(db.objectStoreNames);
          storeNames.forEach(storeName => {
            db.deleteObjectStore(storeName);
          });
        }

        // Create object stores jika belum ada
        if (!db.objectStoreNames.contains(STORE_NAMES.STORIES)) {
          const storiesStore = db.createObjectStore(STORE_NAMES.STORIES, { 
            keyPath: 'id' 
          });
          storiesStore.createIndex('timestamp', 'timestamp', { unique: false });
          storiesStore.createIndex('synced', 'synced', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_NAMES.OFFLINE_STORIES)) {
          const offlineStore = db.createObjectStore(STORE_NAMES.OFFLINE_STORIES, { 
            keyPath: 'id'
          });
          offlineStore.createIndex('timestamp', 'timestamp', { unique: false });
          offlineStore.createIndex('synced', 'synced', { unique: false });
          offlineStore.createIndex('syncAttempts', 'syncAttempts', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_NAMES.SYNC_QUEUE)) {
          const syncStore = db.createObjectStore(STORE_NAMES.SYNC_QUEUE, { 
            keyPath: 'id'
          });
          syncStore.createIndex('status', 'status', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_NAMES.SETTINGS)) {
          db.createObjectStore(STORE_NAMES.SETTINGS, { 
            keyPath: 'key'
          });
        }

        console.log('✅ IndexedDB stores created successfully');
      };
    });
  }

  // ===== OFFLINE STORIES MANAGEMENT =====

  async saveOfflineStory(storyData) {
    if (!this.db) await this.init();
    
    const offlineStory = {
      ...storyData,
      id: `offline_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      synced: false,
      syncAttempts: 0,
      lastSyncAttempt: null,
      // Store photo info dan base64
      photoInfo: storyData.photo instanceof File ? {
        name: storyData.photo.name,
        type: storyData.photo.type,
        size: storyData.photo.size
      } : null
    };

    // Convert File to base64 untuk penyimpanan
    if (storyData.photo instanceof File) {
      try {
        offlineStory.photoBase64 = await this.fileToBase64(storyData.photo);
      } catch (error) {
        console.error('Error converting photo to base64:', error);
      }
    }

    return new Promise((resolve, reject) => {
      try {
        const transaction = this.db.transaction([STORE_NAMES.OFFLINE_STORIES], 'readwrite');
        const store = transaction.objectStore(STORE_NAMES.OFFLINE_STORIES);
        
        const request = store.put(offlineStory);
        
        request.onsuccess = () => {
          console.log('✅ Offline story saved:', offlineStory.id);
          resolve(offlineStory);
        };
        
        request.onerror = () => {
          console.error('Error saving offline story:', request.error);
          reject(request.error);
        };
      } catch (error) {
        reject(error);
      }
    });
  }

  async fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result);
      reader.onerror = error => reject(error);
    });
  }

  async getUnsyncedStories() {
    if (!this.db) await this.init();
    
    return new Promise((resolve, reject) => {
      try {
        const transaction = this.db.transaction([STORE_NAMES.OFFLINE_STORIES], 'readonly');
        const store = transaction.objectStore(STORE_NAMES.OFFLINE_STORIES);
        
        // Gunakan getAll dengan filter manual untuk menghindari error index
        const request = store.getAll();
        
        request.onsuccess = () => {
          const allStories = request.result || [];
          const unsyncedStories = allStories.filter(story => 
            story.synced === false || story.synced === undefined
          );
          console.log(`📝 Found ${unsyncedStories.length} unsynced stories out of ${allStories.length} total`);
          resolve(unsyncedStories);
        };

        request.onerror = () => {
          console.error('Error getting unsynced stories:', request.error);
          reject(request.error);
        };
      } catch (error) {
        console.error('Error in getUnsyncedStories:', error);
        resolve([]); // Return empty array instead of rejecting
      }
    });
  }

  async markStoryAsSynced(offlineId, serverId) {
    if (!this.db) await this.init();
    
    return new Promise((resolve, reject) => {
      try {
        const transaction = this.db.transaction([STORE_NAMES.OFFLINE_STORIES], 'readwrite');
        const store = transaction.objectStore(STORE_NAMES.OFFLINE_STORIES);
        
        const getRequest = store.get(offlineId);
        
        getRequest.onsuccess = () => {
          const story = getRequest.result;
          if (!story) {
            console.log('Story not found for marking as synced:', offlineId);
            resolve(false);
            return;
          }

          story.synced = true;
          story.serverId = serverId;
          story.syncedAt = new Date().toISOString();
          story.updatedAt = new Date().toISOString();
          
          const updateRequest = store.put(story);
          
          updateRequest.onsuccess = () => {
            console.log('✅ Story marked as synced:', offlineId);
            resolve(true);
          };
          
          updateRequest.onerror = () => {
            console.error('Error marking story as synced:', updateRequest.error);
            reject(updateRequest.error);
          };
        };
        
        getRequest.onerror = () => {
          console.error('Error getting story for sync:', getRequest.error);
          reject(getRequest.error);
        };
      } catch (error) {
        reject(error);
      }
    });
  }

  async deleteOfflineStory(id) {
    if (!this.db) await this.init();
    
    return new Promise((resolve, reject) => {
      try {
        const transaction = this.db.transaction([STORE_NAMES.OFFLINE_STORIES], 'readwrite');
        const store = transaction.objectStore(STORE_NAMES.OFFLINE_STORIES);
        
        const request = store.delete(id);
        
        request.onsuccess = () => {
          console.log('✅ Offline story deleted:', id);
          resolve(true);
        };
        
        request.onerror = () => {
          console.error('Error deleting offline story:', request.error);
          reject(request.error);
        };
      } catch (error) {
        reject(error);
      }
    });
  }

  // ===== SYNC WITH SERVER =====

  async syncOfflineStories() {
    try {
      console.log('🔄 Starting offline stories sync...');
      
      const unsyncedStories = await this.getUnsyncedStories();
      console.log(`📝 Found ${unsyncedStories.length} stories to sync`);

      if (unsyncedStories.length === 0) {
        return { successful: 0, failed: 0, total: 0, errors: [] };
      }

      const results = {
        successful: 0,
        failed: 0,
        total: unsyncedStories.length,
        errors: []
      };

      for (const story of unsyncedStories) {
        try {
          console.log(`🔄 Syncing story: ${story.id}`);
          
          if (story.syncAttempts > 3) {
            console.log(`⏭️ Skipping story ${story.id} - too many failed attempts`);
            results.failed++;
            results.errors.push({
              storyId: story.id,
              error: 'Too many sync attempts'
            });
            continue;
          }

          // Prepare form data
          const formData = new FormData();
          formData.append('description', story.description);
          
          // Handle photo - convert base64 back to File
          if (story.photoBase64 && story.photoInfo) {
            try {
              const blob = await this.base64ToBlob(story.photoBase64, story.photoInfo.type);
              const file = new File([blob], story.photoInfo.name, { 
                type: story.photoInfo.type 
              });
              formData.append('photo', file);
            } catch (photoError) {
              console.error('Error converting base64 to file:', photoError);
              // Continue without photo
            }
          }
          
          if (story.lat !== undefined && story.lon !== undefined) {
            formData.append('lat', story.lat.toString());
            formData.append('lon', story.lon.toString());
          }

          // Send to server menggunakan fetch langsung
          const token = localStorage.getItem('token');
          if (!token) {
            throw new Error('No authentication token available');
          }

          const response = await fetch('https://story-api.dicoding.dev/v1/stories', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${token}`
            },
            body: formData
          });

          if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`HTTP ${response.status}: ${errorText}`);
          }

          const responseData = await response.json();
          console.log('✅ Story synced successfully:', responseData);

          // Mark as synced
          await this.markStoryAsSynced(
            story.id, 
            responseData.data?.id || `server_${Date.now()}`
          );
          
          // Remove from offline stories
          await this.deleteOfflineStory(story.id);
          
          results.successful++;
          console.log(`✅ Successfully synced story: ${story.id}`);
          
        } catch (error) {
          console.error(`❌ Failed to sync story ${story.id}:`, error);
          
          // Update sync attempts
          await this.updateSyncAttempts(story.id);
          
          results.failed++;
          results.errors.push({
            storyId: story.id,
            error: error.message
          });
        }
      }

      console.log('✅ Sync completed:', results);
      return results;

    } catch (error) {
      console.error('❌ Error during sync process:', error);
      throw error;
    }
  }

  async base64ToBlob(base64, contentType) {
    try {
      const response = await fetch(base64);
      if (!response.ok) {
        throw new Error(`Failed to fetch base64: ${response.status}`);
      }
      return await response.blob();
    } catch (error) {
      console.error('Error converting base64 to blob:', error);
      throw error;
    }
  }

  async updateSyncAttempts(storyId) {
    try {
      const story = await this.getOfflineStory(storyId);
      if (story) {
        story.syncAttempts = (story.syncAttempts || 0) + 1;
        story.lastSyncAttempt = new Date().toISOString();
        story.updatedAt = new Date().toISOString();
        
        await this.saveOfflineStory(story);
      }
    } catch (error) {
      console.error('Error updating sync attempts:', error);
    }
  }

  async getOfflineStory(id) {
    if (!this.db) await this.init();
    
    return new Promise((resolve, reject) => {
      try {
        const transaction = this.db.transaction([STORE_NAMES.OFFLINE_STORIES], 'readonly');
        const store = transaction.objectStore(STORE_NAMES.OFFLINE_STORIES);
        
        const request = store.get(id);
        
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      } catch (error) {
        reject(error);
      }
    });
  }

  // ===== BASIC CRUD OPERATIONS =====

  async saveStory(story) {
    if (!this.db) await this.init();
    
    return new Promise((resolve, reject) => {
      try {
        const transaction = this.db.transaction([STORE_NAMES.STORIES], 'readwrite');
        const store = transaction.objectStore(STORE_NAMES.STORIES);
        
        const storyToSave = {
          ...story,
          timestamp: new Date().toISOString(),
          createdAt: story.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          synced: true // Stories dari API dianggap sudah synced
        };
        
        const request = store.put(storyToSave);
        
        request.onsuccess = () => {
          console.log('✅ Story saved to IndexedDB:', storyToSave.id);
          resolve(request.result);
        };
        
        request.onerror = () => reject(request.error);
      } catch (error) {
        reject(error);
      }
    });
  }

  async getAllStories() {
    if (!this.db) await this.init();
    
    return new Promise((resolve, reject) => {
      try {
        const transaction = this.db.transaction([STORE_NAMES.STORIES], 'readonly');
        const store = transaction.objectStore(STORE_NAMES.STORIES);
        const request = store.getAll();

        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      } catch (error) {
        reject(error);
      }
    });
  }

  async deleteStory(id) {
    if (!this.db) await this.init();
    
    return new Promise((resolve, reject) => {
      try {
        const transaction = this.db.transaction([STORE_NAMES.STORIES], 'readwrite');
        const store = transaction.objectStore(STORE_NAMES.STORIES);
        const request = store.delete(id);

        request.onsuccess = () => {
          console.log('✅ Story deleted from IndexedDB:', id);
          resolve(true);
        };

        request.onerror = () => reject(request.error);
      } catch (error) {
        reject(error);
      }
    });
  }

  // ===== SEARCH & FILTER =====

  async searchStories(query) {
    try {
      const allStories = await this.getAllStories();
      
      const results = allStories.filter(story => 
        story.description && 
        story.description.toLowerCase().includes(query.toLowerCase())
      );
      
      console.log(`🔍 Search for "${query}" found ${results.length} stories`);
      return results;
    } catch (error) {
      console.error('Error searching stories:', error);
      return [];
    }
  }

  async getStoriesSortedByDate(descending = true) {
    try {
      const allStories = await this.getAllStories();
      
      return allStories.sort((a, b) => {
        const dateA = new Date(a.createdAt || a.timestamp);
        const dateB = new Date(b.createdAt || b.timestamp);
        return descending ? dateB - dateA : dateA - dateB;
      });
    } catch (error) {
      console.error('Error sorting stories:', error);
      return [];
    }
  }

  // ===== DATABASE MANAGEMENT =====

  async getDatabaseStats() {
    if (!this.db) await this.init();
    
    const stats = {};
    const storeNames = Object.values(STORE_NAMES);
    
    for (const storeName of storeNames) {
      try {
        const count = await new Promise((resolve, reject) => {
          const transaction = this.db.transaction([storeName], 'readonly');
          const store = transaction.objectStore(storeName);
          const request = store.count();

          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        
        stats[storeName] = count;
      } catch (error) {
        console.error(`Error counting ${storeName}:`, error);
        stats[storeName] = 0;
      }
    }
    
    return stats;
  }

  async clearAllData() {
    if (!this.db) await this.init();
    
    return new Promise((resolve, reject) => {
      try {
        const transaction = this.db.transaction(
          Object.values(STORE_NAMES), 
          'readwrite'
        );

        let clearedCount = 0;
        const storeNames = Object.values(STORE_NAMES);

        storeNames.forEach(storeName => {
          if (this.db.objectStoreNames.contains(storeName)) {
            const store = transaction.objectStore(storeName);
            const clearRequest = store.clear();
            
            clearRequest.onsuccess = () => {
              clearedCount++;
              console.log(`🧹 Cleared store: ${storeName}`);
            };
          }
        });

        transaction.oncomplete = () => {
          console.log(`✅ All IndexedDB data cleared from ${clearedCount} stores`);
          resolve(true);
        };

        transaction.onerror = () => reject(transaction.error);
      } catch (error) {
        reject(error);
      }
    });
  }

  isReady() {
    return this.db !== null && this.initialized;
  }

  // Method untuk debugging
  async debugStores() {
    if (!this.db) await this.init();
    
    const debugInfo = {};
    
    for (const storeName of Object.values(STORE_NAMES)) {
      try {
        const data = await new Promise((resolve) => {
          const transaction = this.db.transaction([storeName], 'readonly');
          const store = transaction.objectStore(storeName);
          const request = store.getAll();
          
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => resolve([]);
        });
        
        debugInfo[storeName] = {
          count: data.length,
          sample: data.slice(0, 2) // First 2 items as sample
        };
      } catch (error) {
        debugInfo[storeName] = { error: error.message };
      }
    }
    
    return debugInfo;
  }
}

// Create singleton instance
const indexedDBService = new IndexedDBService();

export { IndexedDBService };
export default indexedDBService;