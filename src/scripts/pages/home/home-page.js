// src/scripts/pages/home-page.js
import ApiDataSource from '../../data/api.js';
import { showFormattedDate } from '../../utils/index.js';
import indexedDBService from '../../data/indexed-db.js';

export default class HomePage {
  constructor() {
    this.stories = [];
    this.map = null;
    this.markers = [];
    this.isIndexedDBAvailable = false;
    this.mapInitialized = false;
  }

  async render() {
    const token = localStorage.getItem('token');
    const addStoryButton = token ? `
      <div style="text-align: center; margin-bottom: 20px;">
        <a href="#/stories/add" class="submit-button">➕ Tambah Cerita Baru</a>
      </div>
    ` : '';

    return `
      <section class="container">
        <div class="page-header">
          <h1>Story Map</h1>
          <p>Cerita perjalanan dari berbagai tempat</p>
        </div>
        
        <!-- Connection Status -->
        <div class="connection-status" id="connection-status">
          ${navigator.onLine ? '🟢 Online' : '🔴 Offline'}
        </div>

        <!-- Push Notification Toggle -->
        <div class="push-notification-toggle" id="notification-section" style="text-align: center; margin: 15px 0;">
          <label>
            <input type="checkbox" id="notificationToggle">
            🔔 Aktifkan Push Notifications
          </label>
        </div>
        
        ${addStoryButton}
        
        <div class="content-layout">
          <aside class="stories-sidebar">
            <h2>Daftar Cerita</h2>
            
            <!-- Search and Filter -->
            <div class="search-filter" style="margin-bottom: 20px;">
              <input type="text" id="searchInput" placeholder="Cari cerita..." 
                     style="width: 100%; padding: 10px; margin-bottom: 10px; border: 1px solid #ddd; border-radius: 5px;">
              <select id="sortSelect" style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px;">
                <option value="newest">Terbaru</option>
                <option value="oldest">Terlama</option>
              </select>
            </div>

            <div id="stories-list" class="stories-list">
              <div class="loading">Memuat cerita...</div>
            </div>

            <!-- Offline Stories Section -->
            <div class="offline-stories-section" id="offline-stories-section" style="display: none; margin-top: 20px; padding: 15px; background: #f8f9fa; border-radius: 8px;">
              <h3>📱 Cerita Offline</h3>
              <div id="offline-stories-list" class="offline-stories-list"></div>
              <button class="sync-button" id="sync-button" style="width: 100%; margin-top: 10px;">🔄 Sync Sekarang</button>
            </div>
          </aside>
          
          <main class="map-container">
            <div id="map" class="map"></div>
          </main>
        </div>
      </section>
    `;
  }

  async afterRender() {
    // URUTAN YANG BENAR:
    // 1. Init IndexedDB
    await this.initIndexedDB();
    
    // 2. Setup event listeners dan UI components dulu
    this.setupEventListeners();
    this.setupNotificationToggle();
    this.updateConnectionStatus();
    
    // 3. Init map TERLEBIH DAHULU
    await this.initMap();
    
    // 4. Load stories SETELAH map siap
    await this.loadStories();
    
    // 5. Check offline stories terakhir
    await this.checkOfflineStories();
  }

  async initIndexedDB() {
    try {
      if ('indexedDB' in window && indexedDBService) {
        await indexedDBService.init();
        this.isIndexedDBAvailable = true;
        console.log('✅ IndexedDB initialized successfully');
      } else {
        console.warn('❌ IndexedDB not supported or service not available');
        this.isIndexedDBAvailable = false;
      }
    } catch (error) {
      console.error('❌ Error initializing IndexedDB:', error);
      this.isIndexedDBAvailable = false;
    }
  }

  async initMap() {
    const mapContainer = document.getElementById('map');
    if (!mapContainer) {
      console.error('Map container not found');
      this.mapInitialized = false;
      return;
    }
    
    try {
      // Tunggu hingga container siap
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Set initial view to Indonesia
      this.map = L.map('map').setView([-2.5489, 118.0149], 5);

      // OpenStreetMap layer
      const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
      });

      // Google Satellite layer
      const satelliteLayer = L.tileLayer('https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
        attribution: '© Google Satellite',
        subdomains: ['mt0','mt1','mt2','mt3'],
        maxZoom: 20
      });

      // Add default layer
      osmLayer.addTo(this.map);

      // Layer control
      const baseMaps = {
        "Peta Standar": osmLayer,
        "Satelit": satelliteLayer
      };

      L.control.layers(baseMaps).addTo(this.map);

      this.mapInitialized = true;
      console.log('✅ Map initialized successfully');
      
    } catch (error) {
      console.error('❌ Error initializing map:', error);
      this.mapInitialized = false;
      mapContainer.innerHTML = `
        <div class="error-message" style="background: #f8d7da; color: #721c24; padding: 20px; border-radius: 8px; text-align: center;">
          <h3>❌ Gagal Memuat Peta</h3>
          <p>${error.message}</p>
          <p>Pastikan koneksi internet tersedia dan Leaflet.js terload dengan benar.</p>
          <button onclick="location.reload()" class="submit-button" style="margin-top: 15px;">
            🔄 Muat Ulang Halaman
          </button>
        </div>
      `;
    }
  }

  async loadStories() {
    try {
      console.log('📖 Loading stories from API...');
      
      const response = await ApiDataSource.getAllStories();
      this.stories = response.listStory || [];
      
      console.log(`✅ Successfully loaded ${this.stories.length} stories`);
      console.log('Sample story photo URLs:', this.stories.slice(0, 3).map(s => s.photoUrl));
      
      this.renderStoriesList();
      
      // TUNGGU SEBENTAR SEBELUM MENAMBAH MARKER
      setTimeout(() => {
        this.addMarkersToMap();
      }, 500);
      
    } catch (error) {
      console.error('❌ Error loading stories:', error);
      this.showErrorFallback(error);
    }
  }

  showErrorFallback(error) {
    const storiesList = document.getElementById('stories-list');
    
    if (!storiesList) return;

    if (error.message.includes('Session expired') || error.message.includes('401')) {
      storiesList.innerHTML = `
        <div class="error-message">
          <p>Sesi telah berakhir. Silakan <a href="#/login" style="color: #3498db;">login kembali</a>.</p>
          <p>Atau lanjutkan melihat cerita publik:</p>
          <button id="load-guest-stories" class="submit-button">Lihat Cerita Publik</button>
        </div>
      `;
      
      document.getElementById('load-guest-stories')?.addEventListener('click', () => {
        this.loadStoriesAsGuest();
      });
    } else {
      storiesList.innerHTML = `
        <div class="error-message">
          Gagal memuat cerita: ${error.message}
          <br><br>
          <button id="load-guest-stories" class="submit-button">Coba Lihat Cerita Publik</button>
          <button id="load-sample-stories" class="submit-button" style="background: #95a5a6; margin-top: 10px;">Lihat Contoh Cerita</button>
        </div>
      `;
      
      document.getElementById('load-guest-stories')?.addEventListener('click', () => {
        this.loadStoriesAsGuest();
      });
      
      document.getElementById('load-sample-stories')?.addEventListener('click', () => {
        this.loadSampleStories();
      });
    }
  }

  async loadStoriesAsGuest() {
    try {
      console.log('👤 Loading stories as guest...');
      
      const response = await fetch('https://story-api.dicoding.dev/v1/stories?size=20');
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const data = await response.json();
      
      if (data.error) {
        throw new Error(data.message);
      }
      
      this.stories = data.listStory || [];
      
      // Fix image URLs untuk guest stories
      this.stories = this.stories.map(story => ({
        ...story,
        photoUrl: ApiDataSource.fixImageUrl(story.photoUrl)
      }));
      
      console.log(`✅ Successfully loaded ${this.stories.length} guest stories`);
      this.renderStoriesList();
      
      setTimeout(() => {
        this.addMarkersToMap();
      }, 500);
      
    } catch (error) {
      console.error('❌ Error loading guest stories:', error);
      this.loadSampleStories();
    }
  }

  loadSampleStories() {
    console.log('📝 Loading sample stories...');
    
    this.stories = [
      {
        id: '1',
        name: 'Dicoding Indonesia',
        description: 'Kantor Dicoding Indonesia di Bandung',
        photoUrl: ApiDataSource.createPlaceholderImage('#3498db', 'Dicoding Office'),
        createdAt: new Date().toISOString(),
        lat: -6.9175,
        lon: 107.6191
      },
      {
        id: '2', 
        name: 'Monumen Nasional',
        description: 'Monumen Nasional Jakarta - Ikon ibu kota Indonesia',
        photoUrl: ApiDataSource.createPlaceholderImage('#e74c3c', 'Monas Jakarta'),
        createdAt: new Date(Date.now() - 86400000).toISOString(),
        lat: -6.1754,
        lon: 106.8272
      },
      {
        id: '3',
        name: 'Candi Borobudur',
        description: 'Candi Buddha terbesar di dunia di Magelang',
        photoUrl: ApiDataSource.createPlaceholderImage('#27ae60', 'Borobudur'),
        createdAt: new Date(Date.now() - 172800000).toISOString(),
        lat: -7.6079,
        lon: 110.2038
      },
      {
        id: '4',
        name: 'Pantai Kuta Bali',
        description: 'Pantai terkenal di Bali untuk melihat sunset',
        photoUrl: ApiDataSource.createPlaceholderImage('#f39c12', 'Kuta Beach'),
        createdAt: new Date(Date.now() - 259200000).toISOString(),
        lat: -8.7222,
        lon: 115.1707
      }
    ];
    
    console.log(`✅ Loaded ${this.stories.length} sample stories`);
    
    const storiesList = document.getElementById('stories-list');
    if (storiesList) {
      storiesList.innerHTML = `
        <div class="info-message" style="background: #d1ecf1; color: #0c5460; padding: 10px; border-radius: 5px; margin-bottom: 15px;">
          <p><strong>Info:</strong> Menampilkan contoh cerita (koneksi API terbatas)</p>
        </div>
      `;
      
      this.renderStoriesList();
      
      setTimeout(() => {
        this.addMarkersToMap();
      }, 500);
    }
  }

  renderStoriesList() {
    const storiesList = document.getElementById('stories-list');
    
    if (!storiesList) return;
    
    if (this.stories.length === 0) {
      storiesList.innerHTML = `
        <div class="no-stories" style="text-align: center; padding: 40px; color: #7f8c8d;">
          <p>📝 Belum ada cerita yang dibagikan</p>
          <p>Jadilah yang pertama membagikan pengalaman perjalanan Anda!</p>
          <a href="#/stories/add" class="submit-button" style="margin-top: 15px;">➕ Tambah Cerita Pertama</a>
        </div>
      `;
      return;
    }

    storiesList.innerHTML = this.stories.map(story => `
      <article class="story-card" data-id="${story.id}" tabindex="0" 
               style="cursor: pointer; transition: all 0.3s ease;">
        <img src="${story.photoUrl}" 
             alt="${story.description}" 
             class="story-image"
             loading="lazy"
             onerror="this.src='${ApiDataSource.createPlaceholderImage('#95a5a6', 'Gagal Memuat Gambar')}'"
             style="width: 100%; height: 200px; object-fit: cover; border-radius: 8px; margin-bottom: 12px;">
        <div class="story-content">
          <h3 class="story-description" style="margin: 0 0 8px 0; font-size: 1.1rem; color: #2c3e50;">
            ${story.description}
          </h3>
          <p class="story-author" style="margin: 0 0 5px 0; color: #7f8c8d; font-size: 0.9rem;">
            👤 Oleh: ${story.name || 'Anonymous'}
          </p>
          <p class="story-meta" style="margin: 0 0 5px 0; color: #95a5a6; font-size: 0.85rem;">
            <time datetime="${story.createdAt}">
              📅 ${showFormattedDate ? showFormattedDate(story.createdAt, 'id-ID') : new Date(story.createdAt).toLocaleDateString('id-ID')}
            </time>
          </p>
          ${story.lat && story.lon ? `
            <p class="story-location" style="margin: 0; color: #3498db; font-size: 0.85rem; font-weight: 500;">
              📍 ${story.lat.toFixed(4)}, ${story.lon.toFixed(4)}
            </p>
          ` : ''}
        </div>
      </article>
    `).join('');

    // Add click event listeners to story cards
    storiesList.querySelectorAll('.story-card').forEach(card => {
      card.addEventListener('click', () => this.focusOnStory(card.dataset.id));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.focusOnStory(card.dataset.id);
        }
      });
    });
  }

  addMarkersToMap() {
    if (!this.map || !this.mapInitialized) {
      console.error('Map not initialized - cannot add markers');
      return;
    }

    // Clear existing markers
    this.markers.forEach(marker => {
      try {
        this.map.removeLayer(marker);
      } catch (error) {
        console.warn('Error removing marker:', error);
      }
    });
    this.markers = [];

    let hasValidMarkers = false;
    let markersAdded = 0;

    this.stories.forEach(story => {
      // Check if story has valid coordinates
      if (story.lat && story.lon && 
          typeof story.lat === 'number' && 
          typeof story.lon === 'number' &&
          !isNaN(story.lat) && !isNaN(story.lon)) {
        
        try {
          const marker = L.marker([story.lat, story.lon])
            .addTo(this.map)
            .bindPopup(`
              <div class="popup-content" style="max-width: 250px;">
                <img src="${story.photoUrl}" 
                     alt="${story.description}" 
                     onerror="this.src='${ApiDataSource.createPlaceholderImage('#95a5a6', 'Gagal Memuat')}'"
                     style="width: 100%; height: 150px; object-fit: cover; border-radius: 8px; margin-bottom: 10px;">
                <p style="margin: 5px 0; font-weight: bold;">${story.description}</p>
                <p style="margin: 3px 0; color: #666; font-size: 0.9em;">👤 ${story.name || 'Anonymous'}</p>
                <p style="margin: 3px 0; color: #666; font-size: 0.8em;">
                  📅 ${showFormattedDate ? showFormattedDate(story.createdAt, 'id-ID') : new Date(story.createdAt).toLocaleDateString('id-ID')}
                </p>
              </div>
            `);
          
          this.markers.push(marker);
          hasValidMarkers = true;
          markersAdded++;
          
        } catch (error) {
          console.error('Error adding marker for story:', story.id, error);
        }
      }
    });

    // Fit map to show all markers if there are valid markers
    if (hasValidMarkers && this.markers.length > 0) {
      try {
        const group = new L.featureGroup(this.markers);
        this.map.fitBounds(group.getBounds().pad(0.1));
        console.log(`✅ Added ${markersAdded} markers to map`);
      } catch (error) {
        console.error('Error fitting map bounds:', error);
      }
    } else {
      console.log('ℹ️ No valid markers to display on map');
    }
  }

  focusOnStory(storyId) {
    const story = this.stories.find(s => s.id === storyId);
    
    if (!story || !story.lat || !story.lon || !this.map || !this.mapInitialized) {
      console.log('Cannot focus on story - map or story data not available');
      return;
    }
    
    // Fly to story location
    this.map.flyTo([story.lat, story.lon], 13, {
      duration: 1
    });
    
    // Find and open the corresponding marker popup
    setTimeout(() => {
      this.markers.forEach(marker => {
        const latLng = marker.getLatLng();
        if (latLng.lat === story.lat && latLng.lng === story.lon) {
          marker.openPopup();
        }
      });
    }, 1000);
  }

  async setupNotificationToggle() {
    const toggle = document.getElementById('notificationToggle');
    if (!toggle) return;

    try {
      const status = await ApiDataSource.getPushNotificationStatus();
      
      toggle.checked = status.subscribed;
      
      toggle.addEventListener('change', async (e) => {
        try {
          if (e.target.checked) {
            await ApiDataSource.subscribeToPushNotifications();
            this.showMessage('🔔 Notifikasi diaktifkan!', 'success');
          } else {
            await ApiDataSource.unsubscribeFromPushNotifications();
            this.showMessage('🔕 Notifikasi dinonaktifkan', 'info');
          }
        } catch (error) {
          console.error('Notification toggle error:', error);
          toggle.checked = !toggle.checked; // Revert change
          this.showMessage('❌ Gagal mengubah pengaturan notifikasi', 'error');
        }
      });
    } catch (error) {
      console.error('Setup notification toggle error:', error);
    }
  }

  async checkOfflineStories() {
    try {
      // PERIKSA APAKAH INDEXEDDB TERSEDIA
      if (!this.isIndexedDBAvailable || !indexedDBService) {
        console.log('ℹ️ IndexedDB not available for offline stories');
        return;
      }

      console.log('🔍 Checking for offline stories...');
      const unsyncedStories = await indexedDBService.getUnsyncedStories();
      const offlineSection = document.getElementById('offline-stories-section');
      const offlineList = document.getElementById('offline-stories-list');
      const syncButton = document.getElementById('sync-button');

      if (!offlineSection || !offlineList) {
        console.log('Offline section elements not found');
        return;
      }

      if (unsyncedStories && unsyncedStories.length > 0) {
        offlineSection.style.display = 'block';
        
        offlineList.innerHTML = unsyncedStories.map(story => `
          <div class="offline-story-item" style="background: white; padding: 12px; margin: 8px 0; border-radius: 6px; border-left: 4px solid #f39c12;">
            <div class="offline-story-content">
              <p style="margin: 0 0 5px 0; font-weight: 500;">${story.description || 'No description'}</p>
              <small style="color: #7f8c8d;">Dibuat: ${new Date(story.createdAt || story.timestamp).toLocaleDateString('id-ID')}</small>
              <br>
              <small style="color: #e74c3c;">Percobaan sync: ${story.syncAttempts || 0}</small>
            </div>
            <button class="delete-offline-story" data-id="${story.id}" 
                    style="background: #e74c3c; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; margin-top: 8px;">
              Hapus
            </button>
          </div>
        `).join('');

        // Add event listeners for delete buttons
        offlineList.querySelectorAll('.delete-offline-story').forEach(button => {
          button.addEventListener('click', async (e) => {
            const storyId = e.target.dataset.id;
            await this.deleteOfflineStory(storyId);
          });
        });

        // Sync button event listener
        if (syncButton) {
          syncButton.onclick = () => this.syncOfflineStories();
        }
      } else {
        offlineSection.style.display = 'none';
      }
    } catch (error) {
      console.error('Error checking offline stories:', error);
    }
  }

  async deleteOfflineStory(storyId) {
    try {
      if (!this.isIndexedDBAvailable) {
        throw new Error('IndexedDB not available');
      }
      
      await indexedDBService.deleteOfflineStory(storyId);
      this.showMessage('✅ Cerita offline berhasil dihapus', 'success');
      await this.checkOfflineStories();
    } catch (error) {
      console.error('Error deleting offline story:', error);
      this.showMessage('❌ Gagal menghapus cerita offline', 'error');
    }
  }

  async syncOfflineStories() {
    try {
      if (!this.isIndexedDBAvailable) {
        throw new Error('IndexedDB not available');
      }

      const syncButton = document.getElementById('sync-button');
      if (syncButton) {
        syncButton.disabled = true;
        syncButton.textContent = '🔄 Menyinkronisasi...';
      }

      const result = await indexedDBService.syncOfflineStories();
      
      this.showMessage(
        `✅ Berhasil menyinkronisasi ${result.successful} cerita. Gagal: ${result.failed}`,
        result.successful > 0 ? 'success' : 'warning'
      );

      // Reload stories to show updated list
      await this.loadStories();
      await this.checkOfflineStories();

    } catch (error) {
      console.error('Error syncing offline stories:', error);
      this.showMessage('❌ Gagal menyinkronisasi cerita offline', 'error');
    } finally {
      const syncButton = document.getElementById('sync-button');
      if (syncButton) {
        syncButton.disabled = false;
        syncButton.textContent = '🔄 Sync Sekarang';
      }
    }
  }

  setupEventListeners() {
    // Search functionality
    const searchInput = document.getElementById('searchInput');
    const sortSelect = document.getElementById('sortSelect');

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.filterStories(e.target.value);
      });
    }

    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        this.sortStories(e.target.value);
      });
    }

    // Online/offline detection
    window.addEventListener('online', () => {
      this.updateConnectionStatus();
      this.showMessage('🌐 Koneksi internet tersedia', 'success');
      // Auto-sync when coming online
      setTimeout(() => this.syncOfflineStories(), 2000);
    });

    window.addEventListener('offline', () => {
      this.updateConnectionStatus();
      this.showMessage('🔴 Anda sedang offline', 'warning');
    });
  }

  filterStories(query) {
    if (!query.trim()) {
      this.renderStoriesList();
      return;
    }

    const filteredStories = this.stories.filter(story =>
      story.description.toLowerCase().includes(query.toLowerCase()) ||
      (story.name && story.name.toLowerCase().includes(query.toLowerCase()))
    );
    
    this.renderFilteredStories(filteredStories);
  }

  sortStories(order) {
    const sortedStories = [...this.stories].sort((a, b) => {
      const dateA = new Date(a.createdAt);
      const dateB = new Date(b.createdAt);
      return order === 'newest' ? dateB - dateA : dateA - dateB;
    });
    
    this.renderFilteredStories(sortedStories);
  }

  renderFilteredStories(stories) {
    const storiesList = document.getElementById('stories-list');
    
    if (!storiesList) return;

    if (stories.length === 0) {
      storiesList.innerHTML = `
        <div class="no-stories" style="text-align: center; padding: 40px; color: #7f8c8d;">
          <p>🔍 Tidak ada cerita yang sesuai dengan pencarian</p>
        </div>
      `;
      return;
    }

    storiesList.innerHTML = stories.map(story => `
      <article class="story-card" data-id="${story.id}" tabindex="0" style="cursor: pointer;">
        <img src="${story.photoUrl}" 
             alt="${story.description}" 
             class="story-image"
             loading="lazy"
             onerror="this.src='${ApiDataSource.createPlaceholderImage('#95a5a6', 'Gagal Memuat Gambar')}'"
             style="width: 100%; height: 200px; object-fit: cover; border-radius: 8px; margin-bottom: 12px;">
        <div class="story-content">
          <h3 class="story-description" style="margin: 0 0 8px 0; font-size: 1.1rem; color: #2c3e50;">
            ${story.description}
          </h3>
          <p class="story-author" style="margin: 0 0 5px 0; color: #7f8c8d; font-size: 0.9rem;">
            👤 Oleh: ${story.name || 'Anonymous'}
          </p>
          <p class="story-meta" style="margin: 0 0 5px 0; color: #95a5a6; font-size: 0.85rem;">
            <time datetime="${story.createdAt}">
              📅 ${showFormattedDate ? showFormattedDate(story.createdAt, 'id-ID') : new Date(story.createdAt).toLocaleDateString('id-ID')}
            </time>
          </p>
          ${story.lat && story.lon ? `
            <p class="story-location" style="margin: 0; color: #3498db; font-size: 0.85rem; font-weight: 500;">
              📍 ${story.lat.toFixed(4)}, ${story.lon.toFixed(4)}
            </p>
          ` : ''}
        </div>
      </article>
    `).join('');

    // Re-add event listeners
    storiesList.querySelectorAll('.story-card').forEach(card => {
      card.addEventListener('click', () => this.focusOnStory(card.dataset.id));
    });
  }

  updateConnectionStatus() {
    const statusElement = document.getElementById('connection-status');
    if (statusElement) {
      const isOnline = navigator.onLine;
      statusElement.textContent = isOnline ? '🟢 Terhubung ke Internet' : '🔴 Mode Offline';
      statusElement.className = `connection-status ${isOnline ? 'online' : 'offline'}`;
    }
  }

  showMessage(message, type) {
    // Remove existing messages
    const existingMessages = document.querySelectorAll('.global-message');
    existingMessages.forEach(msg => msg.remove());

    const messageElement = document.createElement('div');
    messageElement.className = `global-message ${type}-message`;
    messageElement.style.cssText = `
      position: fixed;
      top: 100px;
      right: 20px;
      padding: 16px 24px;
      border-radius: 8px;
      color: white;
      z-index: 10000;
      max-width: 350px;
      box-shadow: 0 8px 25px rgba(0,0,0,0.15);
      animation: slideIn 0.3s ease;
      font-weight: 600;
      background-color: ${type === 'success' ? '#27ae60' : 
                        type === 'error' ? '#e74c3c' : 
                        type === 'warning' ? '#f39c12' : '#3498db'};
    `;
    messageElement.textContent = message;
    document.body.appendChild(messageElement);

    setTimeout(() => {
      if (messageElement.parentNode) {
        messageElement.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => {
          if (messageElement.parentNode) {
            messageElement.remove();
          }
        }, 300);
      }
    }, 5000);
  }

  cleanup() {
    // Cleanup map
    if (this.map) {
      this.map.remove();
      this.map = null;
      this.mapInitialized = false;
    }
    
    // Clear markers
    this.markers = [];
    
    console.log('🧹 HomePage cleaned up');
  }
}