import ApiDataSource from '../../data/api';

export default class RegisterPage {
  async render() {
    return `
      <section class="auth-container">
        <div class="auth-card">
          <h1>Buat Akun Baru</h1>
          <form id="register-form" class="auth-form">
            <div class="form-group">
              <label for="name">Nama</label>
              <input 
                type="text" 
                id="name" 
                name="name" 
                required
                aria-describedby="name-error"
              >
              <span id="name-error" class="error-message" aria-live="polite"></span>
            </div>
            
            <div class="form-group">
              <label for="email">Email</label>
              <input 
                type="email" 
                id="email" 
                name="email" 
                required
                aria-describedby="email-error"
              >
              <span id="email-error" class="error-message" aria-live="polite"></span>
            </div>
            
            <div class="form-group">
              <label for="password">Password</label>
              <input 
                type="password" 
                id="password" 
                name="password" 
                required
                minlength="8"
                aria-describedby="password-error"
              >
              <span id="password-error" class="error-message" aria-live="polite"></span>
            </div>
            
            <button type="submit" class="submit-button">Daftar</button>
          </form>
          
          <p class="auth-link">
            Sudah punya akun? <a href="#/login">Masuk di sini</a>
          </p>
        </div>
      </section>
    `;
  }

  async afterRender() {
    this.setupFormValidation();
  }

  setupFormValidation() {
    const form = document.getElementById('register-form');
    const nameInput = document.getElementById('name');
    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      if (this.validateForm()) {
        await this.handleRegistration();
      }
    });

    nameInput.addEventListener('input', () => this.validateName());
    emailInput.addEventListener('input', () => this.validateEmail());
    passwordInput.addEventListener('input', () => this.validatePassword());
  }

  validateForm() {
    return this.validateName() && this.validateEmail() && this.validatePassword();
  }

  validateName() {
    const name = document.getElementById('name').value;
    const errorElement = document.getElementById('name-error');
    
    if (!name) {
      errorElement.textContent = 'Nama harus diisi';
      return false;
    }
    
    if (name.length < 2) {
      errorElement.textContent = 'Nama minimal 2 karakter';
      return false;
    }
    
    errorElement.textContent = '';
    return true;
  }

  validateEmail() {
    const email = document.getElementById('email').value;
    const errorElement = document.getElementById('email-error');
    
    if (!email) {
      errorElement.textContent = 'Email harus diisi';
      return false;
    }
    
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errorElement.textContent = 'Format email tidak valid';
      return false;
    }
    
    errorElement.textContent = '';
    return true;
  }

  validatePassword() {
    const password = document.getElementById('password').value;
    const errorElement = document.getElementById('password-error');
    
    if (!password) {
      errorElement.textContent = 'Password harus diisi';
      return false;
    }
    
    if (password.length < 8) {
      errorElement.textContent = 'Password minimal 8 karakter';
      return false;
    }
    
    errorElement.textContent = '';
    return true;
  }

  async handleRegistration() {
    const submitButton = document.querySelector('.submit-button');
    const originalText = submitButton.textContent;
    
    try {
      submitButton.textContent = 'Memproses...';
      submitButton.disabled = true;

      const formData = {
        name: document.getElementById('name').value,
        email: document.getElementById('email').value,
        password: document.getElementById('password').value,
      };

      const response = await ApiDataSource.register(formData);
      this.showMessage('Registrasi berhasil! Silakan login.', 'success');
      
      setTimeout(() => {
        window.location.hash = '#/login';
      }, 2000);
      
    } catch (error) {
      this.showMessage(`Registrasi gagal: ${error.message}`, 'error');
    } finally {
      submitButton.textContent = originalText;
      submitButton.disabled = false;
    }
  }

  showMessage(message, type) {
    const messageElement = document.createElement('div');
    messageElement.className = `message ${type}-message`;
    messageElement.textContent = message;
    messageElement.setAttribute('role', 'alert');
    
    const form = document.getElementById('register-form');
    form.insertBefore(messageElement, form.firstChild);
    
    setTimeout(() => {
      messageElement.remove();
    }, 5000);
  }
}