let isAudioActive = false;
let countdownInterval;
let adzanSchedulerTimeout;
let currentPrayerData = null; // Menyimpan data sholat yang sedang aktif

// === Konstanta API (Didefinisikan di atas agar mudah diakses) ===
const KEMENAG_API_BASE_URL = 'https://api.myquran.com/v2';
const DEFAULT_CITY_ID = '1301'; // Kota Jakarta
const DEFAULT_CITY_NAME = 'Kota Jakarta';

// ===========================================
// FUNGSI MODE GELAP/TERANG
// ===========================================
document.addEventListener('DOMContentLoaded', () => {
    const toggleButton = document.getElementById('mode-toggle');
    const body = document.body;

    function applyMode(mode) {
        if (mode === 'light') {
            body.classList.add('light-mode');
            toggleButton.innerHTML = '<i class="fas fa-moon"></i>';
            toggleButton.title = 'Beralih ke Mode Gelap';
        } else {
            body.classList.remove('light-mode');
            toggleButton.innerHTML = '<i class="fas fa-sun"></i>';
            toggleButton.title = 'Beralih ke Mode Terang';
        }
    }

    const savedMode = localStorage.getItem('theme');

    if (savedMode) {
        applyMode(savedMode);
    } else {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        applyMode(prefersDark ? 'dark' : 'light');
    }

    toggleButton.addEventListener('click', () => {
        const currentMode = body.classList.contains('light-mode') ? 'light' : 'dark';
        const newMode = currentMode === 'dark' ? 'light' : 'dark';

        applyMode(newMode);
        localStorage.setItem('theme', newMode);

        // Memicu aktivasi audio pada interaksi
        enableAudio();
    });
});

// ===========================================
// FUNGSI UTAMA JADWAL SHOLAT
// ===========================================
document.addEventListener('DOMContentLoaded', () => {
    // === ELEMEN DOM ===
    const locationDisplay = document.getElementById('lokasi');
    const dateDisplay = document.getElementById('tanggal-hari-ini');
    const clockDisplay = document.getElementById('live-clock');
    const adzanAudio = document.getElementById('audioAdzan');

    const prayerTimeElements = {
        subuh: document.getElementById('subuh'),
        dzuhur: document.getElementById('dzuhur'),
        ashar: document.getElementById('ashar'),
        maghrib: document.getElementById('maghrib'),
        isya: document.getElementById('isya'),
    };

    const nextPrayerNameEl = document.getElementById('next-prayer-name');
    const countdownTimerEl = document.getElementById('countdown-timer');

    const searchInput = document.getElementById('search-input');
    const searchButton = document.getElementById('search-button');
    const detectLocationButton = document.getElementById('detect-location-button');
    const searchResultsContainer = document.getElementById('search-results');

    const prayerCards = document.querySelectorAll('.card');
    
    // Global variable for clock interval (used to clear it)
    window.clockInterval = null;

    // --- FUNGSI AUDIO (DIJAMIN AKTIF SAAT INTERAKSI) ---
    function enableAudio() {
        if (isAudioActive) return;

        if (adzanAudio) {
            adzanAudio.volume = 0;
            adzanAudio.play().then(() => {
                isAudioActive = true;
                adzanAudio.pause();
                adzanAudio.volume = 1;
                console.log("Audio Adzan berhasil diaktifkan.");
            }).catch(e => {
                console.warn('Gagal memutar audio inisial. Pastikan browser mengizinkan autoplay setelah interaksi.');
            });
        }
    }

    function playAdzanIfAllowed(prayerName) {
        if (isAudioActive) {
            console.log(`!!! ADZAN ${prayerName.toUpperCase()} BERKUMANDANG !!!`);
            adzanAudio.currentTime = 0; // Reset audio
            adzanAudio.play().catch(e => console.error('Gagal memutar Adzan:', e));
        } else {
            console.log(`[Pengingat] Adzan ${prayerName} harusnya berbunyi, tapi izin audio belum diberikan.`);
        }
    }

    // --- FUNGSI UTAMA ---

    function startLiveClock() {
        if (window.clockInterval) clearInterval(window.clockInterval);

        window.clockInterval = setInterval(() => {
            const now = new Date();
            // Catatan: Karena menggunakan Kemenag API (tanpa data Timezone),
            // kita mengandalkan waktu lokal browser pengguna (id-ID).
            clockDisplay.textContent = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        }, 1000);
    }

    function displayCurrentDate() {
        const now = new Date();
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        dateDisplay.textContent = now.toLocaleDateString('id-ID', options);
    }

    function getSholatDate(timeString, nextDay = false) {
        const [hour, minute] = timeString.split(':').map(Number);
        const now = new Date();
        // Catatan: Waktu sholat dari API Kemenag adalah waktu lokal.
        const sholatTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
        if (nextDay) {
            sholatTime.setDate(sholatTime.getDate() + 1);
        }
        return sholatTime;
    }

    async function getPrayerTimes(cityId, cityName) {
        locationDisplay.textContent = `${cityName} (Memuat...)`;
        try {
            const date = new Date();
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');

            const response = await fetch(`${KEMENAG_API_BASE_URL}/sholat/jadwal/${cityId}/${year}/${month}/${day}`);
            if (!response.ok) throw new Error('Gagal mengambil data jadwal sholat.');

            const result = await response.json();

            if (result.status && result.data && result.data.jadwal) {
                currentPrayerData = result.data.jadwal;
                updateUIPrayerTimes(currentPrayerData, cityName);
                startCountdownAndAdzanScheduler(currentPrayerData);
            } else {
                throw new Error('Format data tidak sesuai atau data jadwal kosong.');
            }
        } catch (error) {
            console.error("Error fetching prayer times:", error);
            alert('Tidak dapat memuat jadwal sholat. Silakan coba lagi.');
            locationDisplay.textContent = 'Gagal Memuat';
        }
    }

    function updateUIPrayerTimes(prayerData, cityName) {
        locationDisplay.textContent = cityName;
        prayerTimeElements.subuh.textContent = prayerData.subuh;
        prayerTimeElements.dzuhur.textContent = prayerData.dzuhur;
        prayerTimeElements.ashar.textContent = prayerData.ashar;
        prayerTimeElements.maghrib.textContent = prayerData.maghrib;
        prayerTimeElements.isya.textContent = prayerData.isya;
    }

    function startCountdownAndAdzanScheduler(prayerData) {
        if (countdownInterval) clearInterval(countdownInterval);
        if (adzanSchedulerTimeout) clearTimeout(adzanSchedulerTimeout);

        const prayerSchedule = [
            { name: 'Subuh', time: prayerData.subuh },
            { name: 'Dzuhur', time: prayerData.dzuhur },
            { name: 'Ashar', time: prayerData.ashar },
            { name: 'Maghrib', time: prayerData.maghrib },
            { name: 'Isya', time: prayerData.isya },
        ];

        // --- Adzan Scheduler Logic ---
        function scheduleNextAdzan() {
            const now = new Date().getTime();
            let nextSholatTimeMs = null;
            let nextSholatName = null;

            for (const prayer of prayerSchedule) {
                const timeMs = getSholatDate(prayer.time).getTime();
                if (timeMs > now) {
                    if (nextSholatTimeMs === null || timeMs < nextSholatTimeMs) {
                        nextSholatTimeMs = timeMs;
                        nextSholatName = prayer.name;
                    }
                }
            }

            if (!nextSholatTimeMs) {
                // Jika semua sholat hari ini sudah lewat, jadwalkan Subuh besok
                const subuhTimeTomorrow = getSholatDate(prayerSchedule[0].time, true);
                nextSholatTimeMs = subuhTimeTomorrow.getTime();
                nextSholatName = prayerSchedule[0].name;
                // Peringatan: Logika ini tidak akan memuat jadwal baru besok.
                // Untuk jadwal baru, perlu ada fungsi yang memuat jadwal setiap hari.
            }

            const delayMs = nextSholatTimeMs - now;
            const nextTime = new Date(nextSholatTimeMs).toLocaleTimeString('id-ID');

            console.log(`[Scheduler] Menunggu Adzan ${nextSholatName} pada ${nextTime}.`);

            adzanSchedulerTimeout = setTimeout(() => {
                playAdzanIfAllowed(nextSholatName);
                // Re-schedule untuk sholat berikutnya setelah 1 menit
                setTimeout(scheduleNextAdzan, 60000);
            }, delayMs);
        }

        scheduleNextAdzan(); // Mulai penjadwalan

        // --- Countdown Display Logic ---
        countdownInterval = setInterval(() => {
            const now = new Date();
            let nextPrayer = null;

            for (const prayer of prayerSchedule) {
                const prayerTime = getSholatDate(prayer.time);
                if (prayerTime > now) {
                    nextPrayer = { name: prayer.name, time: prayerTime };
                    break;
                }
            }

            if (!nextPrayer) {
                const nextDayPrayerTime = getSholatDate(prayerSchedule[0].time, true);
                nextPrayer = { name: prayerSchedule[0].name, time: nextDayPrayerTime };
            }

            updateCountdownDisplay(nextPrayer);
            highlightNextPrayerCard(nextPrayer.name);

        }, 1000);
    }

    function updateCountdownDisplay(nextPrayer) {
        const now = new Date();
        const diff = nextPrayer.time - now;

        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);

        nextPrayerNameEl.textContent = nextPrayer.name;
        countdownTimerEl.textContent = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }

    function highlightNextPrayerCard(nextPrayerName) {
        prayerCards.forEach(card => {
            card.classList.remove('next-prayer-highlight');
            if (card.getAttribute('data-prayer').toLowerCase() === nextPrayerName.toLowerCase()) {
                card.classList.add('next-prayer-highlight');
            }
        });
    }

    async function searchCity() {
        const query = searchInput.value.trim();
        if (query.length < 3) {
            alert('Masukkan minimal 3 karakter untuk mencari kota.');
            return;
        }

        try {
            const response = await fetch(`${KEMENAG_API_BASE_URL}/sholat/kota/cari/${query}`);
            if (!response.ok) throw new Error('Gagal mencari kota.');

            const result = await response.json();
            displaySearchResults(result.data);
        } catch (error) {
            console.error("Error searching city:", error);
            alert('Gagal mencari kota. Periksa koneksi Anda.');
        }
    }

    function displaySearchResults(cities) {
        searchResultsContainer.innerHTML = '';
        searchResultsContainer.classList.remove('hidden');

        if (!cities || cities.length === 0) {
            searchResultsContainer.innerHTML = '<p class="result-item">Kota tidak ditemukan.</p>';
            return;
        }

        cities.forEach(city => {
            const item = document.createElement('div');
            item.classList.add('result-item');
            item.textContent = city.lokasi;
            item.addEventListener('click', () => {
                // Pilih kota dari hasil pencarian
                getPrayerTimes(city.id, city.lokasi);
                searchResultsContainer.classList.add('hidden');
                searchInput.value = '';
            });
            searchResultsContainer.appendChild(item);
        });
    }

    /**
     * Menggunakan Geolocation untuk mendapatkan koordinat, lalu mencari nama kota terdekat
     * yang ada di database Kemenag untuk mendapatkan jadwal sholat.
     */
    function useCurrentLocation() {
        if ("geolocation" in navigator) {
            locationDisplay.textContent = "Mendeteksi lokasi...";
            navigator.geolocation.getCurrentPosition(async (position) => {
                const { latitude, longitude } = position.coords;

                try {
                    // 1. Lakukan Reverse Geocoding (OpenStreetMap Nominatim)
                    const reverseResponse = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10&addressdetails=1`);
                    const data = await reverseResponse.json();
                    
                    // Coba dapatkan nama kota, kabupaten, atau provinsi
                    const cityGuess = data.address.city || data.address.town || data.address.county || data.address.state || 'Jakarta';

                    // 2. Cari Kota di Kemenag API (Gunakan kata pertama dari tebakan kota)
                    const searchQuery = cityGuess.split(' ')[0];
                    const searchResponse = await fetch(`${KEMENAG_API_BASE_URL}/sholat/kota/cari/${searchQuery}`);
                    const searchData = await searchResponse.json();

                    if (searchData.data && searchData.data.length > 0) {
                        // Ambil kota paling relevan dari hasil pencarian (yang pertama)
                        const cityId = searchData.data[0].id;
                        const cityName = searchData.data[0].lokasi;
                        getPrayerTimes(cityId, cityName);
                    } else {
                        // Fallback ke Jakarta jika pencarian kota gagal
                        getPrayerTimes(DEFAULT_CITY_ID, DEFAULT_CITY_NAME);
                        alert('Tidak dapat menemukan kota Anda di database, menampilkan jadwal untuk Jakarta.');
                    }
                } catch (error) {
                    console.error("Error with geolocation reverse lookup or city search:", error);
                    getPrayerTimes(DEFAULT_CITY_ID, DEFAULT_CITY_NAME);
                    alert('Gagal mendapatkan nama lokasi atau mencari kota, menampilkan jadwal untuk Jakarta.');
                }
            }, (error) => {
                // Tangani error Geolocation
                console.error("Geolocation error:", error);
                let message = 'Gagal mengakses lokasi.';
                if (error.code === 1) { // PERMISSION_DENIED
                    message = 'Izin lokasi ditolak. Menampilkan jadwal untuk Jakarta.';
                } else if (error.code === 3) { // TIMEOUT
                    message = 'Batas waktu deteksi lokasi habis. Menampilkan jadwal untuk Jakarta.';
                }
                alert(message);
                getPrayerTimes(DEFAULT_CITY_ID, DEFAULT_CITY_NAME);
            });
        } else {
            alert("Browser Anda tidak mendukung Geolocation. Menampilkan jadwal untuk Jakarta.");
            getPrayerTimes(DEFAULT_CITY_ID, DEFAULT_CITY_NAME);
        }
    }


    // === EVENT LISTENERS ===
    searchButton.addEventListener('click', searchCity);
    searchInput.addEventListener('keyup', (event) => {
        if (event.key === 'Enter') {
            searchCity();
        }
    });
    detectLocationButton.addEventListener('click', useCurrentLocation);

    // Sembunyikan hasil pencarian jika klik di luar
    document.addEventListener('click', (event) => {
        const isClickInside = searchInput.contains(event.target) || searchButton.contains(event.target) || searchResultsContainer.contains(event.target);
        if (!isClickInside) {
            searchResultsContainer.classList.add('hidden');
        }
    });

    // === INISIALISASI APLIKASI ===
    function initialize() {
        startLiveClock();
        displayCurrentDate();
        // Memuat jadwal awal berdasarkan lokasi saat ini atau default
        useCurrentLocation();
    }

    initialize();
});