import ApiDataSource from '../../data/api.js';
import indexedDBService from '../../data/indexed-db.js';

class AddStoryPage {
  constructor() {
    this.cameraStream = null;
    this.isCameraActive = false;
    this.videoElement = null;
    this.canvasElement = null;
    this.capturedPhoto = null;
    this.map = null;
    this.marker = null;
    this.selectedLocation = null;
    
    // Bind methods
    this.setupCameraListeners = this.setupCameraListeners.bind(this);
    this.stopCamera = this.stopCamera.bind(this);
    this.handleHashChange = this.handleHashChange.bind(this);
  }

  async render() {
    return `
      <section class="container">
        <div class="page-header">
          <h1>Tambah Cerita Baru</h1>
          <p>Bagikan pengalaman perjalanan Anda dengan komunitas</p>
        </div>

        <div class="connection-status" id="connection-status"></div>

        <form id="addStoryForm" class="story-form">
          <div class="form-row">
            <div class="form-column">
              <div class="form-group">
                <label for="storyDescription">Deskripsi Cerita</label>
                <textarea 
                  id="storyDescription" 
                  name="description" 
                  placeholder="Ceritakan pengalaman perjalanan Anda..." 
                  required
                ></textarea>
                <div class="error-message" id="description-error"></div>
              </div>

              <!-- Camera Section -->
              <div class="camera-container">
                <div class="camera-status" id="camera-status">Kamera Siap</div>
                <h3>Ambil Foto</h3>
                <p>Gunakan kamera perangkat Anda untuk mengambil foto</p>
                
                <div class="camera-options">
                  <button type="button" id="startCamera" class="camera-button">
                    📷 Buka Kamera
                  </button>
                  <button type="button" id="switchCamera" class="camera-button" style="display: none;">
                    🔁 Ganti Kamera
                  </button>
                </div>

                <video id="cameraView" class="camera-preview" autoplay playsinline style="display: none;"></video>
                <canvas id="canvas" style="display: none;"></canvas>

                <div id="cameraControls" class="camera-controls" style="display: none;">
                  <button type="button" id="captureBtn" class="camera-button">
                    📸 Ambil Foto
                  </button>
                  <button type="button" id="retakeBtn" class="camera-button" style="display: none;">
                    🔄 Ambil Ulang
                  </button>
                  <button type="button" id="closeCamera" class="cancel-button">
                    ❌ Tutup Kamera
                  </button>
                </div>

                <div id="imagePreview" class="image-preview" style="display: none;">
                  <p>Foto yang diambil:</p>
                  <img id="previewImage" class="preview-image" alt="Preview foto">
                </div>

                <div id="cameraWarning" class="camera-warning" style="display: none;">
                  Kamera tidak tersedia. Silakan unggah foto dari galeri.
                </div>
              </div>

              <!-- File Upload Fallback -->
              <div class="form-group">
                <label for="photoUpload">Atau Unggah Foto</label>
                <input 
                  type="file" 
                  id="photoUpload" 
                  name="photo" 
                  accept="image/*" 
                  capture="environment"
                >
                <div class="error-message" id="photo-error"></div>
              </div>
            </div>

            <div class="form-column">
              <div class="form-group">
                <label for="locationMap">Pilih Lokasi di Peta</label>
                <div id="locationMap" class="location-map"></div>
                <p class="map-instruction">Klik pada peta untuk memilih lokasi</p>
                <div class="location-buttons">
                  <button type="button" id="getCurrentLocation" class="location-button">
                    📍 Dapatkan Lokasi Saat Ini
                  </button>
                </div>
              </div>

              <div id="selectedLocation" class="selected-location" style="display: none;">
                <strong>Lokasi Terpilih:</strong>
                <span id="locationText">-</span>
              </div>

              <input type="hidden" id="latitude" name="lat">
              <input type="hidden" id="longitude" name="lon">
            </div>
          </div>

          <div class="form-actions">
            <button type="button" id="cancelBtn" class="cancel-button">
              Batal
            </button>
            <button type="submit" class="submit-button" id="submitBtn">
              📤 Publikasikan Cerita
            </button>
          </div>
        </form>
      </section>
    `;
  }

  async afterRender() {
    await this.initializeMap();
    this.setupEventListeners();
    this.setupCameraListeners();
    this.setupNavigationListener();
    this.updateConnectionStatus();
  }

  async initializeMap() {
    try {
      console.log('🗺️ Initializing map...');
      
      // Wait for DOM to be ready
      await new Promise(resolve => setTimeout(resolve, 500));
      
      const mapContainer = document.getElementById('locationMap');
      if (!mapContainer) {
        console.error('❌ Map container not found');
        return;
      }

      // Check if Leaflet is loaded
      if (typeof L === 'undefined') {
        console.error('❌ Leaflet not loaded');
        // Try to load Leaflet dynamically
        await this.loadLeaflet();
      }

      // Default location (Indonesia center)
      const defaultLat = -2.5489;
      const defaultLng = 118.0149;
      const defaultZoom = 5;

      // Initialize map
      this.map = L.map('locationMap').setView([defaultLat, defaultLng], defaultZoom);

      // Add tile layer
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 18
      }).addTo(this.map);

      // Add click event to map
      this.map.on('click', (e) => {
        this.handleMapClick(e);
      });

      // Setup location button
      const locationBtn = document.getElementById('getCurrentLocation');
      if (locationBtn) {
        locationBtn.addEventListener('click', () => this.getUserLocation());
      }

      // Auto get user location
      this.getUserLocation();

      console.log('✅ Map initialized successfully');

    } catch (error) {
      console.error('❌ Error initializing map:', error);
      this.showMapError();
    }
  }

  async loadLeaflet() {
    return new Promise((resolve, reject) => {
      if (typeof L !== 'undefined') {
        resolve();
        return;
      }

      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.7.1/dist/leaflet.css';
      document.head.appendChild(link);

      const script = document.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.7.1/dist/leaflet.js';
      script.onload = () => {
        console.log('✅ Leaflet loaded dynamically');
        resolve();
      };
      script.onerror = () => {
        console.error('❌ Failed to load Leaflet');
        reject(new Error('Failed to load Leaflet'));
      };
      document.head.appendChild(script);
    });
  }

  showMapError() {
    const mapContainer = document.getElementById('locationMap');
    if (mapContainer) {
      mapContainer.innerHTML = `
        <div class="map-error">
          <p>❌ Gagal memuat peta. Pastikan koneksi internet tersedia.</p>
          <button type="button" id="retryMap" class="retry-button">
            🔄 Coba Lagi
          </button>
        </div>
      `;
      
      const retryBtn = document.getElementById('retryMap');
      if (retryBtn) {
        retryBtn.addEventListener('click', () => this.initializeMap());
      }
    }
  }

  getUserLocation() {
    if (!navigator.geolocation) {
      console.log('❌ Geolocation not supported');
      this.showLocationError('Geolocation tidak didukung oleh browser Anda');
      return;
    }

    const locationBtn = document.getElementById('getCurrentLocation');
    if (locationBtn) {
      locationBtn.disabled = true;
      locationBtn.textContent = '🔄 Mendapatkan lokasi...';
    }

    console.log('📍 Getting user location...');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        
        console.log('📍 User location found:', lat, lng);
        
        // Center map on user location
        this.map.setView([lat, lng], 13);
        
        // Add marker at user location
        this.addMarker(lat, lng, 'Lokasi Anda Sekarang');
        
        // Update button
        if (locationBtn) {
          locationBtn.disabled = false;
          locationBtn.textContent = '📍 Dapatkan Lokasi Saat Ini';
        }
        
        this.showMessage('Lokasi berhasil didapatkan!', 'success');
      },
      (error) => {
        console.log('❌ Geolocation error:', error.message);
        
        let errorMessage = 'Gagal mendapatkan lokasi. ';
        switch (error.code) {
          case error.PERMISSION_DENIED:
            errorMessage += 'Izin lokasi ditolak. Silakan izinkan akses lokasi di pengaturan browser.';
            break;
          case error.POSITION_UNAVAILABLE:
            errorMessage += 'Informasi lokasi tidak tersedia.';
            break;
          case error.TIMEOUT:
            errorMessage += 'Permintaan lokasi timeout.';
            break;
          default:
            errorMessage += 'Terjadi kesalahan tidak diketahui.';
        }
        
        this.showLocationError(errorMessage);
        
        // Update button
        if (locationBtn) {
          locationBtn.disabled = false;
          locationBtn.textContent = '📍 Dapatkan Lokasi Saat Ini';
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 60000
      }
    );
  }

  showLocationError(message) {
    this.showMessage(message, 'error');
    
    // Show manual location selection instruction
    const mapInstruction = document.querySelector('.map-instruction');
    if (mapInstruction) {
      mapInstruction.innerHTML += `<br><strong>Silakan pilih lokasi manual dengan klik pada peta</strong>`;
    }
  }

  handleMapClick(e) {
    const { lat, lng } = e.latlng;
    console.log('🗺️ Map clicked:', lat, lng);
    
    this.addMarker(lat, lng, 'Lokasi Terpilih');
    this.updateSelectedLocation(lat, lng);
  }

  addMarker(lat, lng, title = 'Lokasi') {
    // Remove existing marker
    if (this.marker) {
      this.map.removeLayer(this.marker);
    }

    // Add new marker
    this.marker = L.marker([lat, lng])
      .addTo(this.map)
      .bindPopup(title)
      .openPopup();

    // Store selected location
    this.selectedLocation = { lat, lng };

    // Update form fields
    document.getElementById('latitude').value = lat;
    document.getElementById('longitude').value = lng;

    console.log('📍 Marker added:', { lat, lng, title });
  }

  updateSelectedLocation(lat, lng) {
    const selectedLocationDiv = document.getElementById('selectedLocation');
    const locationText = document.getElementById('locationText');
    
    if (selectedLocationDiv && locationText) {
      locationText.textContent = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
      selectedLocationDiv.style.display = 'block';
    }
  }

  setupNavigationListener() {
    // Listen for hash changes (SPA navigation)
    window.addEventListener('hashchange', this.handleHashChange);
    
    // Listen for beforeunload (page refresh/close)
    window.addEventListener('beforeunload', this.stopCamera);
    
    // Listen for page visibility changes
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stopCamera();
      }
    });

    console.log('🎯 Navigation listeners setup for camera management');
  }

  handleHashChange() {
    const currentPath = window.location.hash;
    console.log('🔄 Hash changed to:', currentPath);
    
    // If not on add story page, stop camera and cleanup map
    if (!currentPath.includes('stories/add')) {
      console.log('🚫 Not on add story page, stopping camera and cleaning up...');
      this.stopCamera();
      this.cleanupMap();
    }
  }

  cleanupMap() {
    if (this.map) {
      console.log('🗺️ Cleaning up map...');
      this.map.remove();
      this.map = null;
      this.marker = null;
      this.selectedLocation = null;
    }
  }

  setupCameraListeners() {
    this.videoElement = document.getElementById('cameraView');
    this.canvasElement = document.getElementById('canvas');
    
    const startCameraBtn = document.getElementById('startCamera');
    const switchCameraBtn = document.getElementById('switchCamera');
    const captureBtn = document.getElementById('captureBtn');
    const retakeBtn = document.getElementById('retakeBtn');
    const closeCameraBtn = document.getElementById('closeCamera');
    const photoUpload = document.getElementById('photoUpload');

    if (startCameraBtn) {
      startCameraBtn.addEventListener('click', () => this.startCamera());
    }

    if (switchCameraBtn) {
      switchCameraBtn.addEventListener('click', () => this.switchCamera());
    }

    if (captureBtn) {
      captureBtn.addEventListener('click', () => this.capturePhoto());
    }

    if (retakeBtn) {
      retakeBtn.addEventListener('click', () => this.retakePhoto());
    }

    if (closeCameraBtn) {
      closeCameraBtn.addEventListener('click', () => this.stopCamera());
    }

    if (photoUpload) {
      photoUpload.addEventListener('change', (e) => this.handleFileUpload(e));
    }
  }

  async startCamera(facingMode = 'environment') {
    try {
      // Stop existing camera if any
      if (this.isCameraActive) {
        this.stopCamera();
        await new Promise(resolve => setTimeout(resolve, 500)); // Small delay
      }

      console.log('📷 Starting camera...');
      
      const constraints = {
        video: { 
          facingMode: facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      };

      this.cameraStream = await navigator.mediaDevices.getUserMedia(constraints);
      
      if (this.videoElement) {
        this.videoElement.srcObject = this.cameraStream;
        this.videoElement.style.display = 'block';
        await this.videoElement.play();
        
        this.isCameraActive = true;
        this.updateCameraUI(true);
        this.updateCameraStatus('Kamera Aktif');
        
        console.log('✅ Camera started successfully');
      }
    } catch (error) {
      console.error('❌ Error accessing camera:', error);
      this.showCameraError();
      this.updateCameraStatus('Kamera Error');
    }
  }

  async switchCamera() {
    if (!this.isCameraActive) return;

    const currentFacingMode = this.getCurrentFacingMode();
    const newFacingMode = currentFacingMode === 'user' ? 'environment' : 'user';
    
    console.log(`🔄 Switching camera from ${currentFacingMode} to ${newFacingMode}`);
    await this.startCamera(newFacingMode);
  }

  getCurrentFacingMode() {
    if (!this.cameraStream) return 'environment';
    
    const videoTrack = this.cameraStream.getVideoTracks()[0];
    const settings = videoTrack.getSettings();
    return settings.facingMode || 'environment';
  }

  stopCamera() {
    console.log('🛑 Stopping camera...');
    
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach(track => {
        track.stop();
      });
      this.cameraStream = null;
    }

    if (this.videoElement) {
      this.videoElement.srcObject = null;
      this.videoElement.style.display = 'none';
    }

    this.isCameraActive = false;
    this.updateCameraUI(false);
    this.updateCameraStatus('Kamera Dimatikan');
    
    console.log('✅ Camera stopped successfully');
  }

  updateCameraUI(isActive) {
    const startBtn = document.getElementById('startCamera');
    const switchBtn = document.getElementById('switchCamera');
    const cameraControls = document.getElementById('cameraControls');
    const videoElement = document.getElementById('cameraView');

    if (startBtn) startBtn.style.display = isActive ? 'none' : 'inline-block';
    if (switchBtn) switchBtn.style.display = isActive ? 'inline-block' : 'none';
    if (cameraControls) cameraControls.style.display = isActive ? 'flex' : 'none';
    if (videoElement) videoElement.style.display = isActive ? 'block' : 'none';
  }

  updateCameraStatus(status) {
    const statusElement = document.getElementById('camera-status');
    if (statusElement) {
      statusElement.textContent = status;
      statusElement.className = `camera-status ${this.isCameraActive ? '' : 'inactive'}`;
    }
  }

  showCameraError() {
    const warningElement = document.getElementById('cameraWarning');
    if (warningElement) {
      warningElement.style.display = 'block';
    }
    this.updateCameraUI(false);
  }

  async capturePhoto() {
    if (!this.isCameraActive || !this.canvasElement || !this.videoElement) {
      alert('Kamera belum siap. Silakan buka kamera terlebih dahulu.');
      return;
    }

    try {
      const context = this.canvasElement.getContext('2d');
      const video = this.videoElement;

      // Set canvas size to match video
      this.canvasElement.width = video.videoWidth;
      this.canvasElement.height = video.videoHeight;

      // Draw video frame to canvas
      context.drawImage(video, 0, 0, this.canvasElement.width, this.canvasElement.height);

      // Convert to blob
      this.capturedPhoto = await new Promise((resolve) => {
        this.canvasElement.toBlob((blob) => {
          resolve(blob);
        }, 'image/jpeg', 0.8);
      });

      // Show preview
      const photoUrl = URL.createObjectURL(this.capturedPhoto);
      const previewImage = document.getElementById('previewImage');
      const imagePreview = document.getElementById('imagePreview');
      const retakeBtn = document.getElementById('retakeBtn');
      const captureBtn = document.getElementById('captureBtn');

      if (previewImage) previewImage.src = photoUrl;
      if (imagePreview) imagePreview.style.display = 'block';
      if (retakeBtn) retakeBtn.style.display = 'inline-block';
      if (captureBtn) captureBtn.style.display = 'none';

      // Stop camera after capture
      this.stopCamera();
      
      console.log('✅ Photo captured successfully');

    } catch (error) {
      console.error('Error capturing photo:', error);
      alert('Gagal mengambil foto. Silakan coba lagi.');
    }
  }

  retakePhoto() {
    this.capturedPhoto = null;
    
    const imagePreview = document.getElementById('imagePreview');
    const retakeBtn = document.getElementById('retakeBtn');
    const captureBtn = document.getElementById('captureBtn');

    if (imagePreview) imagePreview.style.display = 'none';
    if (retakeBtn) retakeBtn.style.display = 'none';
    if (captureBtn) captureBtn.style.display = 'inline-block';

    // Restart camera
    this.startCamera().catch(console.error);
  }

  handleFileUpload(event) {
    const file = event.target.files[0];
    if (file) {
      this.capturedPhoto = file;
      
      const previewImage = document.getElementById('previewImage');
      const imagePreview = document.getElementById('imagePreview');
      
      if (previewImage) previewImage.src = URL.createObjectURL(file);
      if (imagePreview) imagePreview.style.display = 'block';
      
      console.log('✅ File uploaded:', file.name);
    }
  }

  setupEventListeners() {
    const form = document.getElementById('addStoryForm');
    const cancelBtn = document.getElementById('cancelBtn');

    if (form) {
      form.addEventListener('submit', (e) => this.handleSubmit(e));
    }

    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        this.stopCamera(); // Stop camera when canceling
        this.cleanupMap(); // Cleanup map when canceling
        window.location.hash = '#/';
      });
    }

    // Online/offline detection
    window.addEventListener('online', () => this.updateConnectionStatus());
    window.addEventListener('offline', () => this.updateConnectionStatus());
  }

  updateConnectionStatus() {
    const statusElement = document.getElementById('connection-status');
    if (statusElement) {
      const isOnline = navigator.onLine;
      statusElement.textContent = isOnline ? '🟢 Terhubung ke Internet' : '🔴 Mode Offline';
      statusElement.className = `connection-status ${isOnline ? 'online' : 'offline'}`;
    }
  }

  async handleSubmit(event) {
    event.preventDefault();
    
    // Validation
    if (!this.selectedLocation) {
      alert('Silakan pilih lokasi di peta terlebih dahulu.');
      return;
    }

    if (!this.capturedPhoto) {
      alert('Silakan ambil foto atau unggah foto terlebih dahulu.');
      return;
    }

    // Stop camera before submission
    this.stopCamera();

    const submitBtn = document.getElementById('submitBtn');
    const description = document.getElementById('storyDescription').value;
    const lat = this.selectedLocation.lat;
    const lon = this.selectedLocation.lng;

    try {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Mengupload...';

      console.log('📝 Preparing story data...', {
        description,
        hasPhoto: !!this.capturedPhoto,
        photoType: this.capturedPhoto?.constructor?.name,
        location: { lat, lon }
      });

  
      let photoToSend = this.capturedPhoto;

      if (this.capturedPhoto instanceof Blob) {
        console.log('🔄 Converting Blob to File...');
        photoToSend = new File([this.capturedPhoto], 'story-photo.jpg', {
          type: 'image/jpeg',
          lastModified: Date.now()
        });
      }
      else if (this.capturedPhoto instanceof File) {
        console.log('✅ Photo is already a File object');
        photoToSend = this.capturedPhoto;
      }
      // Jika format tidak dikenal
      else {
        throw new Error('Format foto tidak dikenali');
      }
      if (photoToSend.size > 1 * 1024 * 1024) {
        throw new Error('Ukuran foto maksimal 1MB. Silakan pilih foto yang lebih kecil.');
      }

      console.log('✅ Final photo details:', {
        name: photoToSend.name,
        type: photoToSend.type,
        size: photoToSend.size,
        isFile: photoToSend instanceof File
      });

      console.log('🌐 Attempting to send story to server...');
      const result = await ApiDataSource.addStory({
        description,
        photo: photoToSend,
        lat,
        lon
      });

      // Cek jika hasilnya dari offline save
      if (result.data && result.data.offline) {
        this.showMessage(result.message, 'success');
      } else {
        this.showMessage('Cerita berhasil dipublikasikan!', 'success');
      }

      // Reset form
      document.getElementById('addStoryForm').reset();
      this.capturedPhoto = null;
      this.selectedLocation = null;
      
      const imagePreview = document.getElementById('imagePreview');
      const selectedLocationDiv = document.getElementById('selectedLocation');
      if (imagePreview) imagePreview.style.display = 'none';
      if (selectedLocationDiv) selectedLocationDiv.style.display = 'none';

      // Cleanup map and redirect to home after delay
      setTimeout(() => {
        this.cleanupMap();
        window.location.hash = '#/';
      }, 2000);

    } catch (error) {
      console.error('❌ Error submitting story:', error);
      this.showMessage(error.message || 'Gagal mempublikasikan cerita. Silakan coba lagi.', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = '📤 Publikasikan Cerita';
    }
  }

  showMessage(message, type) {
    const messageElement = document.createElement('div');
    messageElement.className = `global-message ${type}-message`;
    messageElement.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      padding: 15px 20px;
      border-radius: 8px;
      color: white;
      z-index: 10000;
      max-width: 300px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      animation: slideIn 0.3s ease;
      background-color: ${type === 'success' ? '#27ae60' : '#e74c3c'};
    `;
    messageElement.textContent = message;
    document.body.appendChild(messageElement);

    setTimeout(() => {
      if (messageElement.parentNode) {
        messageElement.remove();
      }
    }, 5000);
  }

  // Cleanup method - called when leaving the page
  cleanup() {
    console.log('🧹 Cleaning up AddStoryPage...');
    this.stopCamera();
    this.cleanupMap();
    
    // Remove event listeners
    window.removeEventListener('hashchange', this.handleHashChange);
    window.removeEventListener('beforeunload', this.stopCamera);
    document.removeEventListener('visibilitychange', this.stopCamera);
    
    // Clean up URL objects
    if (this.capturedPhoto && this.capturedPhoto instanceof Blob) {
      const previewImage = document.getElementById('previewImage');
      if (previewImage && previewImage.src) {
        URL.revokeObjectURL(previewImage.src);
      }
    }
  }
}

export default AddStoryPage;