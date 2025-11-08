import ApiDataSource from '../../data/api';

export default class LoginPage {
  async render() {
    return `
      <section class="auth-container">
        <div class="auth-card">
          <h1>Masuk ke Akun Anda</h1>
          <form id="login-form" class="auth-form">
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
            
            <button type="submit" class="submit-button">Masuk</button>
          </form>
          
          <p class="auth-link">
            Belum punya akun? <a href="#/register">Daftar di sini</a>
          </p>
        </div>
      </section>
    `;
  }

  async afterRender() {
    this.setupFormValidation();
  }

  setupFormValidation() {
    const form = document.getElementById('login-form');
    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      if (this.validateForm()) {
        await this.handleLogin();
      }
    });

    // Real-time validation
    emailInput.addEventListener('input', () => this.validateEmail());
    passwordInput.addEventListener('input', () => this.validatePassword());
  }

  validateForm() {
    return this.validateEmail() && this.validatePassword();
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

  async handleLogin() {
    const submitButton = document.querySelector('.submit-button');
    const originalText = submitButton.textContent;
    
    try {
      submitButton.textContent = 'Memproses...';
      submitButton.disabled = true;

      const formData = {
        email: document.getElementById('email').value,
        password: document.getElementById('password').value,
      };

      const response = await ApiDataSource.login(formData);
      
      localStorage.setItem('token', response.loginResult.token);
      localStorage.setItem('user', JSON.stringify(response.loginResult));
      
      this.showMessage('Login berhasil!', 'success');
      setTimeout(() => {
        window.location.hash = '#/';
      }, 1000);
      
    } catch (error) {
      this.showMessage(`Login gagal: ${error.message}`, 'error');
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
    
    const form = document.getElementById('login-form');
    form.insertBefore(messageElement, form.firstChild);
    
    setTimeout(() => {
      messageElement.remove();
    }, 5000);
  }
}