// ===== DATE UTILS =====
export function showFormattedDate(date, locale = 'en-US', options = {}) {
  return new Date(date).toLocaleDateString(locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    ...options,
  });
}

export function sleep(time = 1000) {
  return new Promise((resolve) => setTimeout(resolve, time));
}

// ===== SKIP LINK IMPLEMENTATION =====
class SkipLink {
  constructor() {
    this.skipLink = document.querySelector('.skip-link');
    this.init();
  }

  init() {
    if (this.skipLink) {
      this.skipLink.addEventListener('click', (e) => this.handleSkipLink(e));
      this.skipLink.addEventListener('keydown', (e) => this.handleKeydown(e));
      console.log('✅ Skip link initialized successfully');
    } else {
      console.warn('⚠️ Skip link element not found');
    }
  }

  handleSkipLink(event) {
    event.preventDefault();
    
    // Remove focus from skip link
    this.skipLink.blur();
    
    // Find main content
    const mainContent = document.getElementById('main-content');
    
    if (mainContent) {
      // Make main content focusable
      mainContent.setAttribute('tabindex', '-1');
      
      // Focus on main content
      mainContent.focus();
      
      // Smooth scroll to main content
      mainContent.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });

      console.log('🎯 Skip to content activated');
      
      // Remove tabindex after focus
      setTimeout(() => {
        if (mainContent.hasAttribute('tabindex')) {
          mainContent.removeAttribute('tabindex');
        }
      }, 1000);
    } else {
      console.error('❌ Main content element (#main-content) not found');
    }
  }

  handleKeydown(event) {
    if (event.key === 'Enter') {
      this.handleSkipLink(event);
    }
  }
}

// Initialize skip link
export function initSkipLink() {
  return new SkipLink();
}

export default SkipLink;