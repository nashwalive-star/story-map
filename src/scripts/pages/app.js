import routes from '../routes/routes.js';
import { getActiveRoute, parseActivePathname } from '../routes/url-parser.js';
import ApiDataSource from '../data/api.js';
import { initSkipLink } from '../utils/index.js'; // Import skip link

class App {
  #content = null;
  #drawerButton = null;
  #navigationDrawer = null;
  #installPrompt = null;
  #installButton = null;
  #cancelInstallButton = null;

  constructor({ navigationDrawer, drawerButton, content }) {
    this.#content = content;
    this.#drawerButton = drawerButton;
    this.#navigationDrawer = navigationDrawer;

    this.#setupDrawer();
    this.#setupSkipLink(); // Initialize skip link
    this.updateNavigation();
    this.#setupServiceWorker(); // Register service worker
    this.#setupInstallPrompt(); // Setup PWA install prompt
    this.#setupConnectionMonitoring(); // Monitor online/offline status
  }

  // ===== SKIP LINK SETUP =====
  #setupSkipLink() {
    try {
      initSkipLink();
      console.log('✅ Skip link initialized');
    } catch (error) {
      console.warn('⚠️ Skip link initialization failed:', error);
    }
  }

  #setupDrawer() {
    this.#drawerButton.addEventListener('click', () => {
      this.#navigationDrawer.classList.toggle('open');
      // Update aria-expanded attribute untuk aksesibilitas
      const isExpanded = this.#navigationDrawer.classList.contains('open');
      this.#drawerButton.setAttribute('aria-expanded', isExpanded);
    });

    document.body.addEventListener('click', (event) => {
      if (
        !this.#navigationDrawer.contains(event.target) &&
        !this.#drawerButton.contains(event.target)
      ) {
        this.#navigationDrawer.classList.remove('open');
        this.#drawerButton.setAttribute('aria-expanded', 'false');
      }

      this.#navigationDrawer.querySelectorAll('a').forEach((link) => {
        if (link.contains(event.target)) {
          this.#navigationDrawer.classList.remove('open');
          this.#drawerButton.setAttribute('aria-expanded', 'false');
        }
      });
    });

    // Keyboard navigation untuk drawer
    this.#drawerButton.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.#drawerButton.click();
      }
    });
  }

  // ===== SERVICE WORKER REGISTRATION =====
  async #setupServiceWorker() {
    if ('serviceWorker' in navigator) {
      try {
        console.log('🔧 Registering Service Worker...');
        
        const registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/'
        });

        console.log('✅ Service Worker registered:', registration);

        // Check for updates
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          console.log('🔄 Service Worker update found:', newWorker);
          
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              console.log('🆕 New content is available; please refresh.');
              this.showAppUpdateNotification();
            }
          });
        });

        // Handle controller change (app updated)
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          console.log('🎯 Service Worker controller changed');
          window.location.reload();
        });

        // Setup push notifications jika user sudah login
        this.#setupPushNotifications();

      } catch (error) {
        console.error('❌ Service Worker registration failed:', error);
      }
    } else {
      console.log('❌ Service Worker not supported');
    }
  }

  // ===== PUSH NOTIFICATIONS SETUP =====
  async #setupPushNotifications() {
    try {
      const token = localStorage.getItem('token');
      if (!token) return;

      const status = await ApiDataSource.getPushNotificationStatus();
      
      if (status.supported && status.permission === 'granted' && !status.subscribed) {
        // Auto-subscribe jika permission sudah granted tapi belum subscribe
        setTimeout(async () => {
          try {
            await ApiDataSource.subscribeToPushNotifications();
            console.log('✅ Auto-subscribed to push notifications');
          } catch (error) {
            console.log('⚠️ Auto-subscription skipped:', error.message);
          }
        }, 3000);
      }
    } catch (error) {
      console.error('Error setting up push notifications:', error);
    }
  }

  // ===== PWA INSTALL PROMPT =====
  #setupInstallPrompt() {
    // Capture the install prompt event
    window.addEventListener('beforeinstallprompt', (event) => {
      console.log('📱 PWA Install prompt available');
      
      // Prevent the mini-infobar from appearing on mobile
      event.preventDefault();
      
      // Stash the event so it can be triggered later
      this.#installPrompt = event;
      
      // Show custom install button
      this.#showInstallPrompt();
    });

    // Handle install button click
    this.#installButton = document.getElementById('install-button');
    this.#cancelInstallButton = document.getElementById('cancel-install');
    
    if (this.#installButton) {
      this.#installButton.addEventListener('click', () => {
        this.#triggerInstall();
      });
    }
    
    if (this.#cancelInstallButton) {
      this.#cancelInstallButton.addEventListener('click', () => {
        this.#hideInstallPrompt();
      });
    }

    // Track app installation
    window.addEventListener('appinstalled', (event) => {
      console.log('🎉 PWA installed successfully');
      this.#hideInstallPrompt();
      this.#installPrompt = null;
      
      // Show success message
      this.showMessage('Aplikasi berhasil diinstall!', 'success');
    });
  }

  #showInstallPrompt() {
    const installPrompt = document.getElementById('install-prompt');
    if (installPrompt) {
      installPrompt.hidden = false;
      installPrompt.style.display = 'block';
    }
  }

  #hideInstallPrompt() {
    const installPrompt = document.getElementById('install-prompt');
    if (installPrompt) {
      installPrompt.hidden = true;
      installPrompt.style.display = 'none';
    }
  }

  async #triggerInstall() {
    if (!this.#installPrompt) {
      console.log('❌ No install prompt available');
      return;
    }

    try {
      // Show the install prompt
      const result = await this.#installPrompt.prompt();
      console.log('📱 Install prompt shown:', result);
      
      // Wait for the user to respond to the prompt
      const choiceResult = await result;
      
      if (choiceResult.outcome === 'accepted') {
        console.log('✅ User accepted the install prompt');
      } else {
        console.log('❌ User dismissed the install prompt');
      }
      
      // Clear the saved prompt since it can't be used again
      this.#installPrompt = null;
      this.#hideInstallPrompt();
      
    } catch (error) {
      console.error('❌ Error triggering install:', error);
    }
  }

  // ===== CONNECTION MONITORING =====
  #setupConnectionMonitoring() {
    // Update UI based on connection status
    const updateOnlineStatus = () => {
      const isOnline = navigator.onLine;
      console.log(`🌐 Connection status: ${isOnline ? 'Online' : 'Offline'}`);
      
      // Update UI elements if needed
      this.#updateConnectionUI(isOnline);
      
      if (isOnline) {
        this.showMessage('Koneksi internet tersedia!', 'success', 3000);
      } else {
        this.showMessage('Anda sedang offline. Beberapa fitur mungkin tidak tersedia.', 'warning', 5000);
      }
    };

    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    
    // Initial check
    updateOnlineStatus();
  }

  #updateConnectionUI(isOnline) {
    // Update connection status indicator jika ada
    const statusIndicator = document.getElementById('connection-status');
    if (statusIndicator) {
      statusIndicator.textContent = isOnline ? '🟢 Online' : '🔴 Offline';
      statusIndicator.className = `connection-status ${isOnline ? 'online' : 'offline'}`;
    }
  }

  // ===== NAVIGATION & AUTH =====
  updateNavigation() {
    const token = localStorage.getItem('token');
    const navList = document.getElementById('nav-list');
    
    if (!navList) {
      console.error('Navigation list not found');
      return;
    }
    
    console.log('Token exists:', !!token);
    
    if (token) {
      navList.innerHTML = `
        <li><a href="#/" aria-label="Beranda">Beranda</a></li>
        <li><a href="#/about" aria-label="Tentang Kami">Tentang</a></li>
        <li><a href="#/stories/add" aria-label="Tambah Cerita Baru">Tambah Cerita</a></li>
        <li><a href="#" id="logout-button" aria-label="Keluar dari akun">Keluar</a></li>
      `;
      
      const logoutButton = document.getElementById('logout-button');
      if (logoutButton) {
        logoutButton.addEventListener('click', (e) => {
          e.preventDefault();
          this.handleLogout();
        });
      }
    } else {
      navList.innerHTML = `
        <li><a href="#/" aria-label="Beranda">Beranda</a></li>
        <li><a href="#/about" aria-label="Tentang Kami">Tentang</a></li>
        <li><a href="#/login" aria-label="Masuk ke akun">Masuk</a></li>
        <li><a href="#/register" aria-label="Daftar akun baru">Daftar</a></li>
      `;
    }

    // Add keyboard navigation untuk accessibility
    navList.querySelectorAll('a').forEach((link, index) => {
      link.setAttribute('tabindex', '0');
    });
  }

  handleLogout() {
    // Unsubscribe from push notifications
    ApiDataSource.unsubscribeFromPushNotifications().catch(error => {
      console.log('Push unsubscribe error (ignored):', error);
    });

    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('pushSubscribed');
    
    this.updateNavigation();
    this.showMessage('Berhasil logout!', 'success');
    
    setTimeout(() => {
      window.location.hash = '#/';
    }, 1500);
  }

  // ===== PAGE RENDERING =====
  // Di dalam class App, modifikasi method renderPage:

async renderPage() {
  try {
    const url = getActiveRoute();
    console.log('🔄 Rendering page for route:', url);
    
    // CLEANUP: Stop camera if leaving add-story page
    const currentPage = this.currentPage;
    if (currentPage && currentPage.cleanup && typeof currentPage.cleanup === 'function') {
      console.log('🧹 Cleaning up previous page...');
      currentPage.cleanup();
    }

    let page = routes[url];

    // Handle dynamic routes
    if (!page) {
      const pathSegments = parseActivePathname();
      console.log('🔍 Path segments for dynamic route:', pathSegments);
      
      // Redirect unknown routes to home
      if (pathSegments.resource === 'stories' && pathSegments.id) {
        console.log('📖 Story detail route detected, redirecting to home');
        window.location.hash = '#/';
        return;
      }
      
      console.error('❌ Route not found:', url);
      this.showErrorPage('Halaman tidak ditemukan', 'Halaman yang Anda cari tidak ada.');
      return;
    }

    console.log('✅ Route found:', url);

    // Check authentication for protected routes
    if (url === '/stories/add') {
      const token = localStorage.getItem('token');
      console.log('🔐 Checking token for /stories/add:', token);
      
      if (!token) {
        console.log('🚫 No token, redirecting to login');
        this.showMessage('Silakan login terlebih dahulu untuk menambah cerita.', 'error');
        setTimeout(() => {
          window.location.hash = '#/login';
        }, 1500);
        return;
      }
    }

    // Store current page instance for cleanup
    this.currentPage = page;

    // VIEW TRANSITIONS API - Enhanced with fallback
    if (document.startViewTransition) {
      const transition = document.startViewTransition(async () => {
        await this.#performPageRender(page);
      });
      
      transition.finished.then(() => {
        console.log('🎭 View transition completed');
      });
    } else {
      await this.#performPageRender(page);
    }

  } catch (error) {
    console.error('❌ Error rendering page:', error);
    this.showErrorPage('Error', 'Terjadi kesalahan saat memuat halaman.');
  }
}

  async #performPageRender(page) {
    try {
      console.log('🎨 Rendering page content...');
      this.#content.innerHTML = await page.render();
      console.log('⚡ Running afterRender...');
      await page.afterRender();
      console.log('✅ Page rendered successfully');
      
      // Focus management untuk accessibility
      this.#focusMainContent();
    } catch (renderError) {
      console.error('❌ Error during page render:', renderError);
      this.showErrorPage('Error', 'Terjadi kesalahan saat memuat halaman.');
    }
  }

  // ===== ACCESSIBILITY FEATURES =====
  #focusMainContent() {
    // Set focus to main content untuk screen readers
    const mainContent = document.getElementById('main-content');
    if (mainContent) {
      // Make sure main content is focusable
      mainContent.setAttribute('tabindex', '-1');
      mainContent.focus();
      
      // Remove tabindex after focus to maintain normal flow
      setTimeout(() => {
        if (mainContent.hasAttribute('tabindex')) {
          mainContent.removeAttribute('tabindex');
        }
      }, 1000);
    }
  }

  // ===== NOTIFICATION & MESSAGE HANDLING =====
  showErrorPage(title, message) {
    this.#content.innerHTML = `
      <section class="container">
        <div class="error-page" style="text-align: center; padding: 50px 20px;">
          <h1>${title}</h1>
          <p>${message}</p>
          <a href="#/" class="submit-button">Kembali ke Beranda</a>
        </div>
      </section>
    `;
    
    this.#focusMainContent();
  }

  showMessage(message, type, duration = 5000) {
    // Create temporary message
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
    `;
    
    if (type === 'success') {
      messageElement.style.backgroundColor = '#27ae60';
    } else if (type === 'error') {
      messageElement.style.backgroundColor = '#e74c3c';
    } else if (type === 'warning') {
      messageElement.style.backgroundColor = '#f39c12';
    } else {
      messageElement.style.backgroundColor = '#3498db';
    }
    
    messageElement.textContent = message;
    messageElement.setAttribute('role', 'alert');
    messageElement.setAttribute('aria-live', 'polite');
    
    document.body.appendChild(messageElement);
    
    // Auto remove after duration
    setTimeout(() => {
      if (messageElement.parentNode) {
        messageElement.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => {
          if (messageElement.parentNode) {
            messageElement.remove();
          }
        }, 300);
      }
    }, duration);
  }

  showAppUpdateNotification() {
    this.showMessage(
      'Versi baru tersedia! Refresh halaman untuk update.',
      'info',
      10000
    );
  }
}

export default App;