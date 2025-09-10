const { ipcRenderer } = require('electron');

class ClipboardReader {
    constructor() {
        this.currentClipboard = '';
        this.isSpeaking = false;
        this.currentSpeech = null;
        this.settings = {
            voice: null,
            speed: 1.0,
            volume: 1.0,
            autoSpeak: false,
            filterUrls: true
        };
        this.availableVoices = [];
        this.initializeElements();
        this.setupEventListeners();
        this.loadSettings();
        this.loadVoices();
        this.showNotification('Clipboard Reader Ready', 'success');
    }

    initializeElements() {
        this.speakerBtn = document.getElementById('speakerBtn');
        this.statusIndicator = document.getElementById('statusIndicator');
        this.statusDot = document.querySelector('.status-dot');
        this.settingsBtn = document.getElementById('settingsBtn');
        this.closeBtn = document.getElementById('closeBtn');
        this.notification = document.getElementById('notification');
        this.notificationText = document.getElementById('notificationText');
        
        // Settings modal elements
        this.settingsModal = document.getElementById('settingsModal');
        this.closeModal = document.getElementById('closeModal');
        this.voiceSelect = document.getElementById('voiceSelect');
        this.speedSlider = document.getElementById('speedSlider');
        this.speedValue = document.getElementById('speedValue');
        this.volumeSlider = document.getElementById('volumeSlider');
        this.volumeValue = document.getElementById('volumeValue');
        this.autoSpeakCheck = document.getElementById('autoSpeak');
        this.filterUrlsCheck = document.getElementById('filterUrls');
        this.testVoiceBtn = document.getElementById('testVoiceBtn');
    }

    setupEventListeners() {
        // Speaker button click
        this.speakerBtn.addEventListener('click', () => {
            this.handleSpeakerClick();
        });

        // Settings button
        this.settingsBtn.addEventListener('click', () => {
            this.openSettings();
        });

        // Close button
        this.closeBtn.addEventListener('click', () => {
            ipcRenderer.invoke('minimize-app');
        });

        // Listen for clipboard changes from main process
        ipcRenderer.on('clipboard-changed', (event, text) => {
            this.handleClipboardChange(text);
        });

        // Listen for TTS commands from main process
        ipcRenderer.on('tts-speak', (event, data) => {
            this.speakWithWebAPI(data.text, data.options);
        });

        ipcRenderer.on('tts-stop', () => {
            this.stopSpeech();
        });

        // Settings modal event listeners
        this.closeModal.addEventListener('click', () => {
            this.closeSettings();
        });

        this.settingsModal.addEventListener('click', (e) => {
            if (e.target === this.settingsModal) {
                this.closeSettings();
            }
        });

        this.voiceSelect.addEventListener('change', () => {
            this.settings.voice = this.voiceSelect.value || null;
            this.saveSettings();
        });

        this.speedSlider.addEventListener('input', () => {
            this.settings.speed = parseFloat(this.speedSlider.value);
            this.speedValue.textContent = this.settings.speed.toFixed(1);
            this.saveSettings();
        });

        this.volumeSlider.addEventListener('input', () => {
            this.settings.volume = parseInt(this.volumeSlider.value) / 100;
            this.volumeValue.textContent = this.volumeSlider.value;
            this.saveSettings();
        });

        this.autoSpeakCheck.addEventListener('change', () => {
            this.settings.autoSpeak = this.autoSpeakCheck.checked;
            this.saveSettings();
        });

        this.filterUrlsCheck.addEventListener('change', () => {
            this.settings.filterUrls = this.filterUrlsCheck.checked;
            this.saveSettings();
        });

        this.testVoiceBtn.addEventListener('click', () => {
            this.testVoice();
        });

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.ctrlKey && e.key === 's') {
                e.preventDefault();
                this.handleSpeakerClick();
            }
            if (e.key === 'Escape') {
                if (this.settingsModal.classList.contains('show')) {
                    this.closeSettings();
                } else {
                    ipcRenderer.invoke('minimize-app');
                }
            }
        });
    }

    async handleSpeakerClick() {
        try {
            // Get current clipboard content
            const clipboardText = await ipcRenderer.invoke('get-clipboard');
            
            if (!clipboardText || clipboardText.trim() === '') {
                this.showNotification('Clipboard is empty', 'error');
                return;
            }

            if (this.isSpeaking) {
                this.showNotification('Already speaking...', 'error');
                return;
            }

            // Clean text for better TTS
            const cleanText = this.preprocessText(clipboardText);
            
            if (cleanText.length > 500) {
                const shouldSpeak = confirm(`Text is ${cleanText.length} characters long. Continue?`);
                if (!shouldSpeak) return;
            }

            this.startSpeaking(cleanText);

        } catch (error) {
            console.error('Speaker click error:', error);
            this.showNotification('Error accessing clipboard', 'error');
        }
    }

    async startSpeaking(text) {
        try {
            this.isSpeaking = true;
            this.speakerBtn.classList.add('speaking');
            this.statusDot.style.background = '#fbbf24';
            
            this.showNotification(`Speaking: ${text.substring(0, 30)}...`, 'success');

            // Use Web Speech API directly
            this.speakWithWebAPI(text, {
                voice: this.settings.voice,
                speed: this.settings.speed,
                volume: this.settings.volume
            });

        } catch (error) {
            console.error('TTS Error:', error);
            this.showNotification('Speech failed', 'error');
            this.stopSpeaking();
        }
    }

    speakWithWebAPI(text, options = {}) {
        try {
            // Stop any current speech
            if (this.currentSpeech) {
                speechSynthesis.cancel();
            }

            // Check if Web Speech API is supported
            if (!('speechSynthesis' in window)) {
                throw new Error('Web Speech API not supported');
            }

            const utterance = new SpeechSynthesisUtterance(text);
            
            // Set voice if specified
            if (options.voice && this.availableVoices.length > 0) {
                const selectedVoice = this.availableVoices.find(voice => 
                    voice.name === options.voice || voice.voiceURI === options.voice
                );
                if (selectedVoice) {
                    utterance.voice = selectedVoice;
                }
            }

            // Set speech properties
            utterance.rate = options.speed || 1.0;
            utterance.volume = options.volume || 1.0;
            utterance.pitch = 1.0;

            // Set event handlers
            utterance.onstart = () => {
                this.isSpeaking = true;
                this.speakerBtn.classList.add('speaking');
                this.statusDot.style.background = '#fbbf24';
            };

            utterance.onend = () => {
                this.stopSpeaking();
            };

            utterance.onerror = (event) => {
                console.error('Speech error:', event.error);
                this.showNotification(`Speech error: ${event.error}`, 'error');
                this.stopSpeaking();
            };

            // Store current speech reference
            this.currentSpeech = utterance;
            
            // Start speaking
            speechSynthesis.speak(utterance);

        } catch (error) {
            console.error('Web Speech API Error:', error);
            this.showNotification('Speech failed', 'error');
            this.stopSpeaking();
        }
    }

    stopSpeech() {
        if (speechSynthesis.speaking) {
            speechSynthesis.cancel();
        }
        this.stopSpeaking();
    }

    stopSpeaking() {
        this.isSpeaking = false;
        this.speakerBtn.classList.remove('speaking');
        this.statusDot.style.background = '#4ade80';
        this.showNotification('Speech completed', 'success');
    }

    handleClipboardChange(text) {
        if (text && text !== this.currentClipboard) {
            this.currentClipboard = text;
            
            // Flash status indicator
            this.statusDot.style.background = '#3b82f6';
            setTimeout(() => {
                this.statusDot.style.background = '#4ade80';
            }, 300);

            const preview = text.length > 50 ? text.substring(0, 50) + '...' : text;
            this.showNotification(`New text copied: ${preview}`, 'success');

            // Auto-speak if enabled
            if (this.settings.autoSpeak && !this.isSpeaking) {
                setTimeout(() => {
                    this.handleSpeakerClick();
                }, 500); // Small delay to avoid speaking immediately
            }
        }
    }

    preprocessText(text) {
        let processedText = text;
        
        if (this.settings.filterUrls) {
            processedText = processedText
                .replace(/https?:\/\/[^\s]+/g, 'link') // Replace URLs
                .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, 'email'); // Replace emails
        }
        
        return processedText
            .replace(/[#*_`]/g, '') // Remove markdown characters
            .replace(/\s+/g, ' ') // Normalize whitespace
            .trim();
    }

    showNotification(message, type = 'success') {
        this.notificationText.textContent = message;
        this.notification.className = `notification ${type}`;
        this.notification.classList.add('show');

        // Auto-hide after 3 seconds
        setTimeout(() => {
            this.notification.classList.remove('show');
        }, 3000);
    }

    // Settings Management Methods
    async loadVoices() {
        try {
            // Use Web Speech API to get voices
            if ('speechSynthesis' in window) {
                // Load voices (might need a delay on some browsers)
                const loadVoices = () => {
                    this.availableVoices = speechSynthesis.getVoices();
                    this.populateVoiceSelect();
                };

                // Load immediately if voices are available
                loadVoices();

                // Also listen for voiceschanged event (some browsers load voices asynchronously)
                speechSynthesis.onvoiceschanged = loadVoices;
            } else {
                this.showNotification('Speech synthesis not supported', 'error');
            }
        } catch (error) {
            console.error('Failed to load voices:', error);
            this.showNotification('Failed to load voices', 'error');
        }
    }

    populateVoiceSelect() {
        this.voiceSelect.innerHTML = '<option value="">System Default</option>';
        
        this.availableVoices.forEach(voice => {
            const option = document.createElement('option');
            option.value = voice.name;
            option.textContent = `${voice.name} (${voice.lang})`;
            this.voiceSelect.appendChild(option);
        });
    }

    openSettings() {
        this.updateSettingsUI();
        this.settingsModal.classList.add('show');
    }

    closeSettings() {
        this.settingsModal.classList.remove('show');
    }

    updateSettingsUI() {
        this.voiceSelect.value = this.settings.voice || '';
        this.speedSlider.value = this.settings.speed;
        this.speedValue.textContent = this.settings.speed.toFixed(1);
        this.volumeSlider.value = Math.round(this.settings.volume * 100);
        this.volumeValue.textContent = Math.round(this.settings.volume * 100);
        this.autoSpeakCheck.checked = this.settings.autoSpeak;
        this.filterUrlsCheck.checked = this.settings.filterUrls;
    }

    saveSettings() {
        localStorage.setItem('clipboardReaderSettings', JSON.stringify(this.settings));
    }

    loadSettings() {
        try {
            const saved = localStorage.getItem('clipboardReaderSettings');
            if (saved) {
                const parsed = JSON.parse(saved);
                this.settings = { ...this.settings, ...parsed };
            }
        } catch (error) {
            console.error('Failed to load settings:', error);
        }
    }

    async testVoice() {
        const testText = 'Hello! This is a voice test. How do I sound?';
        try {
            if (this.isSpeaking) {
                this.showNotification('Please wait for current speech to finish', 'error');
                return;
            }
            
            await this.startSpeaking(testText);
        } catch (error) {
            console.error('Voice test error:', error);
            this.showNotification('Voice test failed', 'error');
        }
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new ClipboardReader();
});

// Handle window focus/blur for better UX
window.addEventListener('focus', () => {
    document.body.style.opacity = '1';
});

window.addEventListener('blur', () => {
    document.body.style.opacity = '0.9';
});