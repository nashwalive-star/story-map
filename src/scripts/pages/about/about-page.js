export default class AboutPage {
  async render() {
    return `
      <section class="container">
        <div class="page-header">
          <h1>Tentang Aplikasi</h1>
        </div>
        
        <article class="about-content">
          <div class="about-section">
            <h2>Story Map</h2>
            <p>
              Aplikasi Story Map adalah platform untuk berbagi cerita perjalanan 
              dan pengalaman dari berbagai tempat di Indonesia. Setiap cerita 
              dilengkapi dengan lokasi pada peta digital.
            </p>
          </div>
          
          <div class="about-section">
            <h2>Fitur Utama</h2>
            <ul class="feature-list">
              <li>📖 Membaca cerita perjalanan dari berbagai lokasi</li>
              <li>🗺️ Menampilkan cerita pada peta interaktif</li>
              <li>➕ Menambah cerita baru dengan lokasi</li>
              <li>📷 Upload foto atau ambil foto langsung dari kamera</li>
              <li>📱 Tampilan responsif untuk semua perangkat</li>
            </ul>
          </div>
          
          <div class="about-section">
            <h2>Teknologi</h2>
            <p>
              Aplikasi ini dibangun menggunakan teknologi modern:
            </p>
            <ul class="tech-list">
              <li>JavaScript ES6+</li>
              <li>Leaflet.js untuk peta</li>
              <li>SPA Architecture</li>
              <li>Responsive Design</li>
              <li>Web Accessibility</li>
            </ul>
          </div>
        </article>
      </section>
    `;
  }

  async afterRender() {
    // Additional initialization if needed
  }
}