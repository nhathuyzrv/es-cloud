const state = {
    token: localStorage.getItem('escloud_token') || null,
    user: JSON.parse(localStorage.getItem('escloud_user') || 'null'),
    pendingAction: null,
    fileIdCounter: 0,
    files: {
        encrypt: [],
        decrypt: [],
        serverUpload: []
    },
    activeJobs: {
        encrypt: null,
        decrypt: null,
        serverUpload: null
    }
};

const toastContainer = document.getElementById('toast-container');
const sidebar = document.getElementById('sidebar');
const sidebarBackdrop = document.getElementById('sidebar-backdrop');
const btnMobileMenu = document.getElementById('btn-mobile-menu');
const btnCloseSidebar = document.getElementById('btn-close-sidebar');
const mobileMediaQuery = window.matchMedia('(max-width: 768px)');

const navItems = document.querySelectorAll('.nav-item');
const navMyFiles = document.getElementById('nav-my-files');
const authGuestBox = document.getElementById('auth-guest-box');
const authUserBox = document.getElementById('auth-user-box');
const userFullname = document.getElementById('user-fullname');
const btnUserMenu = document.getElementById('btn-user-menu');
const userDropdownMenu = document.getElementById('user-dropdown-menu');
const userDropdownArrow = document.getElementById('user-dropdown-arrow');

const viewEncrypt = document.getElementById('view-encrypt');
const viewDecrypt = document.getElementById('view-decrypt');
const viewMyFiles = document.getElementById('view-my-files');

const listContainer = document.getElementById('my-files-list-container');
const uploadContainer = document.getElementById('my-files-upload-container');
const filesTbody = document.getElementById('files-tbody');

function openMobileSidebar() {
    if (!mobileMediaQuery.matches) return;
    sidebar.classList.add('is-open');
    sidebarBackdrop.classList.add('is-open');
    document.body.classList.add('sidebar-open');
    btnMobileMenu.setAttribute('aria-expanded', 'true');
}

function closeMobileSidebar() {
    if (!sidebar.classList.contains('is-open')) return;
    sidebar.classList.remove('is-open');
    sidebarBackdrop.classList.remove('is-open');
    document.body.classList.remove('sidebar-open');
    btnMobileMenu.setAttribute('aria-expanded', 'false');
    toggleUserDropdown(true);
}

btnMobileMenu.addEventListener('click', () => {
    if (sidebar.classList.contains('is-open')) {
        closeMobileSidebar();
    } else {
        openMobileSidebar();
    }
});

btnCloseSidebar.addEventListener('click', closeMobileSidebar);
sidebarBackdrop.addEventListener('click', closeMobileSidebar);

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeMobileSidebar();
    }
});

mobileMediaQuery.addEventListener('change', (e) => {
    if (!e.matches) {
        closeMobileSidebar();
    }
});

let touchStartX = 0;
let touchStartY = 0;

sidebar.addEventListener('touchstart', (e) => {
    if (!sidebar.classList.contains('is-open')) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
}, { passive: true });

sidebar.addEventListener('touchend', (e) => {
    if (!sidebar.classList.contains('is-open')) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX;
    const deltaY = e.changedTouches[0].clientY - touchStartY;
    if (deltaX < -55 && Math.abs(deltaX) > Math.abs(deltaY)) {
        closeMobileSidebar();
    }
}, { passive: true });

function showToast(message, type) {
    while (toastContainer.children.length >= 3) {
        toastContainer.firstElementChild.remove();
    }

    const toast = document.createElement('div');
    let typeClass = 'toast-success';
    if (type === 'error') typeClass = 'toast-error';
    if (type === 'warning') typeClass = 'toast-warning';

    toast.className = 'toast ' + typeClass;
    toast.textContent = message;
    toastContainer.appendChild(toast);

    requestAnimationFrame(() => {
        toast.classList.add('show');
    });

    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => {
            if (toast.parentNode) {
                toast.remove();
            }
        }, 300);
    }, 3000);
}

function openModal(id) {
    document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
}

document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
        closeModal(btn.getAttribute('data-close'));
    });
});

function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return (bytes / Math.pow(1024, i)).toFixed(2) + ' ' + units[i];
}

function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleString('vi-VN');
}

function triggerDownload(blob, filename) {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
}

function toggleUserDropdown(forceClose) {
    const shouldOpen = forceClose === true ? false : userDropdownMenu.classList.contains('hidden');
    userDropdownMenu.classList.toggle('hidden', !shouldOpen);
    userDropdownArrow.classList.toggle('open', shouldOpen);
}

btnUserMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleUserDropdown();
});

document.addEventListener('click', (e) => {
    if (!document.getElementById('user-menu-wrapper').contains(e.target)) {
        toggleUserDropdown(true);
    }
});

function switchTab(target) {
    navItems.forEach((item) => {
        item.classList.toggle('active', item.getAttribute('data-target') === target);
    });
    viewEncrypt.classList.toggle('hidden', target !== 'encrypt');
    viewDecrypt.classList.toggle('hidden', target !== 'decrypt');
    viewMyFiles.classList.toggle('hidden', target !== 'my-files');

    if (target === 'my-files') {
        listContainer.classList.remove('hidden');
        uploadContainer.classList.add('hidden');
        loadMyFiles();
    }
}

navItems.forEach((item) => {
    item.addEventListener('click', () => {
        switchTab(item.getAttribute('data-target'));
        closeMobileSidebar();
    });
});

function syncAuthUI() {
    if (state.token && state.user) {
        authGuestBox.classList.add('hidden');
        authUserBox.classList.remove('hidden');
        navMyFiles.classList.remove('hidden');
        userFullname.textContent = state.user.name;
    } else {
        authGuestBox.classList.remove('hidden');
        authUserBox.classList.add('hidden');
        navMyFiles.classList.add('hidden');
        userFullname.textContent = '';
        toggleUserDropdown(true);
        if (!viewMyFiles.classList.contains('hidden')) {
            switchTab('encrypt');
        }
    }
}

document.getElementById('btn-open-login').addEventListener('click', () => {
    closeMobileSidebar();
    openModal('modal-login');
});
document.getElementById('btn-open-register').addEventListener('click', () => {
    closeMobileSidebar();
    openModal('modal-register');
});
document.getElementById('btn-open-logout').addEventListener('click', () => {
    toggleUserDropdown(true);
    closeMobileSidebar();
    openModal('modal-logout');
});

document.getElementById('btn-confirm-logout').addEventListener('click', () => {
    state.token = null;
    state.user = null;
    localStorage.removeItem('escloud_token');
    localStorage.removeItem('escloud_user');
    closeModal('modal-logout');
    syncAuthUI();
    showToast('Đã đăng xuất khỏi hệ thống', 'success');
});

document.getElementById('form-register').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('reg-name').value.trim();
    const username = document.getElementById('reg-username').value.trim();
    const password = document.getElementById('reg-password').value;

    const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, username, password })
    });
    const data = await res.json();
    if (!res.ok) {
        showToast(data.message || 'Đăng ký thất bại', 'error');
        return;
    }
    e.target.reset();
    closeModal('modal-register');
    showToast('Đăng ký thành công, vui lòng đăng nhập', 'success');
});

document.getElementById('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;

    const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) {
        showToast(data.message || 'Đăng nhập thất bại', 'error');
        return;
    }
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem('escloud_token', data.token);
    localStorage.setItem('escloud_user', JSON.stringify(data.user));
    e.target.reset();
    closeModal('modal-login');
    syncAuthUI();
    showToast('Xin chào, ' + data.user.name, 'success');
});

const zoneConfigs = {
    encrypt: {
        dropzoneId: 'dropzone-encrypt',
        inputId: 'encrypt-file',
        listId: 'file-list-encrypt',
        btnId: 'btn-submit-encrypt',
        btnCancelId: 'btn-cancel-encrypt',
        btnFillId: 'progress-btn-encrypt',
        btnLabelId: 'label-btn-encrypt',
        defaultLabel: 'Mã hóa',
        processingLabel: 'Đang mã hóa...',
        allowEnc: false
    },
    decrypt: {
        dropzoneId: 'dropzone-decrypt',
        inputId: 'decrypt-file',
        listId: 'file-list-decrypt',
        btnId: 'btn-submit-decrypt',
        btnCancelId: 'btn-cancel-decrypt',
        btnFillId: 'progress-btn-decrypt',
        btnLabelId: 'label-btn-decrypt',
        defaultLabel: 'Giải mã',
        processingLabel: 'Đang giải mã...',
        allowEnc: true
    },
    serverUpload: {
        dropzoneId: 'dropzone-server-upload',
        inputId: 'server-upload-file',
        listId: 'file-list-server-upload',
        btnId: 'btn-submit-server-upload',
        btnCancelId: 'btn-cancel-server-upload',
        btnFillId: 'progress-btn-server-upload',
        btnLabelId: 'label-btn-server-upload',
        defaultLabel: 'Mã hóa và lưu trữ',
        processingLabel: 'Đang mã hóa và lưu trữ...',
        allowEnc: false
    }
};

function clearZoneFiles(zoneKey) {
    state.files[zoneKey].forEach((entry) => {
        entry.cancelled = true;
    });
    state.files[zoneKey] = [];
    document.getElementById(zoneConfigs[zoneKey].listId).innerHTML = '';
}

async function readFileInChunks(zoneKey, entry, card, track, fill) {
    const totalSize = entry.file.size;
    const chunkSize = Math.max(256 * 1024, Math.ceil(totalSize / 120));
    let offset = 0;

    try {
        if (totalSize === 0) {
            fill.style.width = '100%';
        } else {
            while (offset < totalSize) {
                if (entry.cancelled) return;
                const slice = entry.file.slice(offset, offset + chunkSize);
                await slice.arrayBuffer();
                offset = Math.min(offset + chunkSize, totalSize);
                const percent = Math.round((offset / totalSize) * 100);
                fill.style.width = percent + '%';
                await new Promise((resolve) => requestAnimationFrame(resolve));
            }
        }

        if (entry.cancelled) return;
        entry.loaded = true;
        setTimeout(() => {
            if (!entry.cancelled) {
                track.classList.add('hidden');
            }
        }, 300);
    } catch (err) {
        if (entry.cancelled) return;
        state.files[zoneKey] = state.files[zoneKey].filter((item) => item.id !== entry.id);
        card.remove();
        showToast('Không thể đọc tệp "' + entry.file.name + '"', 'error');
    }
}

function appendFileCard(zoneKey, entry) {
    const container = document.getElementById(zoneConfigs[zoneKey].listId);
    const card = document.createElement('div');
    card.className = 'file-item-card';
    card.setAttribute('data-file-id', entry.id);

    const topRow = document.createElement('div');
    topRow.className = 'file-item-top';

    const info = document.createElement('div');
    info.className = 'file-item-info';

    const nameEl = document.createElement('span');
    nameEl.className = 'file-item-name';
    nameEl.textContent = entry.file.name;

    const sizeEl = document.createElement('span');
    sizeEl.className = 'file-item-size';
    sizeEl.textContent = formatBytes(entry.file.size);

    info.appendChild(nameEl);
    info.appendChild(sizeEl);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'btn-remove-file';
    removeBtn.textContent = 'Xóa';
    removeBtn.addEventListener('click', () => {
        if (state.activeJobs[zoneKey]) return;
        entry.cancelled = true;
        state.files[zoneKey] = state.files[zoneKey].filter((item) => item.id !== entry.id);
        card.remove();
    });

    topRow.appendChild(info);
    topRow.appendChild(removeBtn);

    const track = document.createElement('div');
    track.className = 'file-progress-track';

    const fill = document.createElement('div');
    fill.className = 'file-progress-fill';
    fill.style.width = '0%';

    track.appendChild(fill);
    card.appendChild(topRow);
    card.appendChild(track);
    container.appendChild(card);

    readFileInChunks(zoneKey, entry, card, track, fill);
}

function addFilesToZone(zoneKey, fileList) {
    if (state.activeJobs[zoneKey]) {
        showToast('Đang xử lý, vui lòng đợi hoặc bấm Hủy', 'warning');
        return;
    }

    const cfg = zoneConfigs[zoneKey];
    const incoming = Array.from(fileList);

    incoming.forEach((file) => {
        const isEnc = file.name.toLowerCase().endsWith('.enc');
        if (cfg.allowEnc && !isEnc) {
            showToast('Chỉ được phép tải lên file .enc', 'warning');
            return;
        }
        if (!cfg.allowEnc && isEnc) {
            showToast('Không được phép tải lên file .enc', 'warning');
            return;
        }

        state.fileIdCounter += 1;
        const entry = {
            id: 'f_' + state.fileIdCounter,
            file,
            loaded: false,
            cancelled: false
        };
        state.files[zoneKey].push(entry);
        appendFileCard(zoneKey, entry);
    });
}

Object.keys(zoneConfigs).forEach((zoneKey) => {
    const cfg = zoneConfigs[zoneKey];
    const dropzone = document.getElementById(cfg.dropzoneId);
    const input = document.getElementById(cfg.inputId);

    dropzone.addEventListener('click', () => {
        if (!state.activeJobs[zoneKey]) {
            input.click();
        }
    });

    input.addEventListener('change', (e) => {
        if (e.target.files && e.target.files.length > 0) {
            addFilesToZone(zoneKey, e.target.files);
            input.value = '';
        }
    });

    dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('drag-over');
    });

    dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('drag-over');
    });

    dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('drag-over');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            addFilesToZone(zoneKey, e.dataTransfer.files);
        }
    });

    const btnCancel = document.getElementById(cfg.btnCancelId);
    btnCancel.addEventListener('click', () => {
        const activeJob = state.activeJobs[zoneKey];
        if (activeJob) {
            activeJob.aborted = true;
            activeJob.xhr.abort();
        }
    });
});

function setButtonProcessing(zoneKey, isProcessing, progressPercent) {
    const cfg = zoneConfigs[zoneKey];
    const btn = document.getElementById(cfg.btnId);
    const btnCancel = document.getElementById(cfg.btnCancelId);
    const fill = document.getElementById(cfg.btnFillId);
    const label = document.getElementById(cfg.btnLabelId);

    btn.disabled = isProcessing;
    btn.classList.toggle('is-processing', isProcessing);
    btnCancel.classList.toggle('hidden', !isProcessing);
    label.textContent = isProcessing ? `${cfg.processingLabel} (${progressPercent}%)` : cfg.defaultLabel;
    fill.style.width = (isProcessing ? progressPercent : 0) + '%';
}

function submitFilesWithProgress(options) {
    const { zoneKey, url, formData, token, responseType, onSuccess } = options;

    if (state.activeJobs[zoneKey]) return;

    const xhr = new XMLHttpRequest();
    const job = { xhr, aborted: false, timer: null };
    state.activeJobs[zoneKey] = job;

    let currentBtnProgress = 5;
    setButtonProcessing(zoneKey, true, currentBtnProgress);

    xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
            const uploadPercent = Math.round((e.loaded / e.total) * 100);
            currentBtnProgress = Math.max(currentBtnProgress, Math.round(uploadPercent * 0.5));
            setButtonProcessing(zoneKey, true, currentBtnProgress);
        }
    };

    xhr.upload.onload = () => {
        job.timer = setInterval(() => {
            if (currentBtnProgress < 92) {
                currentBtnProgress += 4;
                setButtonProcessing(zoneKey, true, currentBtnProgress);
            }
        }, 200);
    };

    xhr.onload = async () => {
        clearInterval(job.timer);

        if (xhr.status >= 200 && xhr.status < 300) {
            setButtonProcessing(zoneKey, true, 100);
            setTimeout(() => {
                state.activeJobs[zoneKey] = null;
                setButtonProcessing(zoneKey, false, 0);
                onSuccess(xhr);
            }, 180);
            return;
        }

        state.activeJobs[zoneKey] = null;
        setButtonProcessing(zoneKey, false, 0);
        let errMessage = 'Thao tác thất bại';
        try {
            if (responseType === 'blob' && xhr.response instanceof Blob) {
                const text = await xhr.response.text();
                const parsed = JSON.parse(text);
                errMessage = parsed.message || errMessage;
            } else if (xhr.responseText) {
                const parsed = JSON.parse(xhr.responseText);
                errMessage = parsed.message || errMessage;
            }
        } catch (err) { }
        showToast(errMessage, 'error');
    };

    xhr.onerror = () => {
        clearInterval(job.timer);
        state.activeJobs[zoneKey] = null;
        setButtonProcessing(zoneKey, false, 0);
        showToast('Lỗi kết nối tới máy chủ', 'error');
    };

    xhr.onabort = () => {
        clearInterval(job.timer);
        state.activeJobs[zoneKey] = null;
        setButtonProcessing(zoneKey, false, 0);
        if (job.aborted) {
            showToast('Đã hủy quá trình xử lý', 'warning');
        }
    };

    xhr.open('POST', url, true);
    if (token) {
        xhr.setRequestHeader('Authorization', 'Bearer ' + token);
    }
    if (responseType) {
        xhr.responseType = responseType;
    }
    xhr.send(formData);
}

document.getElementById('form-encrypt').addEventListener('submit', (e) => {
    e.preventDefault();
    if (state.activeJobs.encrypt) return;

    const entries = state.files.encrypt;
    const password = document.getElementById('encrypt-password').value;

    if (entries.length === 0) {
        showToast('Vui lòng chọn hoặc kéo thả ít nhất một tệp tin', 'warning');
        return;
    }
    if (entries.some((entry) => !entry.loaded)) {
        showToast('Vui lòng đợi các tệp tin tải lên hoàn tất', 'warning');
        return;
    }

    const formData = new FormData();
    entries.forEach((entry) => formData.append('files', entry.file));
    formData.append('password', password);

    submitFilesWithProgress({
        zoneKey: 'encrypt',
        url: '/api/files/encrypt-download',
        formData,
        responseType: 'blob',
        onSuccess: (xhr) => {
            const headerName = xhr.getResponseHeader('X-Filename');
            const fallbackName = entries.length > 1 ? 'escloud_encrypted.zip' : entries[0].file.name + '.enc';
            const filename = headerName ? decodeURIComponent(headerName) : fallbackName;
            triggerDownload(xhr.response, filename);
            clearZoneFiles('encrypt');
            e.target.reset();
            showToast('Mã hóa thành công và đang tải về máy', 'success');
        }
    });
});

async function extractFileSaltHex(file) {
    if (file.size < 16) {
        return null;
    }
    const headerBuffer = await file.slice(0, 16).arrayBuffer();
    const bytes = new Uint8Array(headerBuffer);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

document.getElementById('form-decrypt').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.activeJobs.decrypt) return;

    const entries = state.files.decrypt;
    const password = document.getElementById('decrypt-password').value;

    if (entries.length === 0) {
        showToast('Vui lòng chọn hoặc kéo thả ít nhất một tệp .enc', 'warning');
        return;
    }
    if (entries.some((entry) => !entry.loaded)) {
        showToast('Vui lòng đợi các tệp tin tải lên hoàn tất', 'warning');
        return;
    }

    const submitBtn = document.getElementById('btn-submit-decrypt');
    submitBtn.disabled = true;

    try {
        const verifyPayload = [];
        for (const entry of entries) {
            const saltHex = await extractFileSaltHex(entry.file);
            if (!saltHex) {
                submitBtn.disabled = false;
                showToast(`Tệp "${entry.file.name}" không hợp lệ hoặc bị hỏng`, 'error');
                return;
            }
            verifyPayload.push({ name: entry.file.name, salt: saltHex });
        }

        const verifyRes = await fetch('/api/files/verify-decrypt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password, files: verifyPayload })
        });
        const verifyData = await verifyRes.json();

        if (!verifyRes.ok) {
            submitBtn.disabled = false;
            showToast(verifyData.message || 'Mật khẩu giải mã không chính xác', 'error');
            return;
        }
    } catch (err) {
        submitBtn.disabled = false;
        showToast('Lỗi kết nối tới máy chủ khi kiểm tra mật khẩu', 'error');
        return;
    }

    submitBtn.disabled = false;

    const formData = new FormData();
    entries.forEach((entry) => formData.append('files', entry.file));
    formData.append('password', password);

    submitFilesWithProgress({
        zoneKey: 'decrypt',
        url: '/api/files/decrypt-download',
        formData,
        responseType: 'blob',
        onSuccess: (xhr) => {
            const headerName = xhr.getResponseHeader('X-Filename');
            const fallbackName = entries.length > 1 ? 'escloud_decrypted.zip' : entries[0].file.name.replace(/\.enc$/i, '');
            const filename = headerName ? decodeURIComponent(headerName) : fallbackName;
            triggerDownload(xhr.response, filename);
            clearZoneFiles('decrypt');
            e.target.reset();
            showToast('Giải mã thành công và đang tải về máy', 'success');
        }
    });
});

document.getElementById('btn-switch-upload').addEventListener('click', () => {
    listContainer.classList.add('hidden');
    uploadContainer.classList.remove('hidden');
});

document.getElementById('btn-back-list').addEventListener('click', () => {
    if (state.activeJobs.serverUpload) {
        showToast('Đang tải file lên, vui lòng đợi hoặc bấm Hủy', 'warning');
        return;
    }
    uploadContainer.classList.add('hidden');
    listContainer.classList.remove('hidden');
    loadMyFiles();
});

document.getElementById('form-server-upload').addEventListener('submit', (e) => {
    e.preventDefault();
    if (state.activeJobs.serverUpload) return;

    const entries = state.files.serverUpload;
    const password = document.getElementById('server-upload-password').value;

    if (entries.length === 0) {
        showToast('Vui lòng chọn hoặc kéo thả ít nhất một tệp tin', 'warning');
        return;
    }
    if (entries.some((entry) => !entry.loaded)) {
        showToast('Vui lòng đợi các tệp tin tải lên hoàn tất', 'warning');
        return;
    }

    const formData = new FormData();
    entries.forEach((entry) => formData.append('files', entry.file));
    formData.append('password', password);

    submitFilesWithProgress({
        zoneKey: 'serverUpload',
        url: '/api/files/encrypt-upload',
        formData,
        token: state.token,
        onSuccess: () => {
            clearZoneFiles('serverUpload');
            e.target.reset();
            uploadContainer.classList.add('hidden');
            listContainer.classList.remove('hidden');
            loadMyFiles();
            showToast('Mã hóa và lưu trữ file lên server thành công', 'success');
        }
    });
});

async function loadMyFiles() {
    if (!state.token) return;
    const res = await fetch('/api/files', {
        headers: { Authorization: 'Bearer ' + state.token }
    });
    if (!res.ok) {
        showToast('Không thể tải danh sách file', 'error');
        return;
    }
    const files = await res.json();
    filesTbody.innerHTML = '';

    if (files.length === 0) {
        const emptyRow = document.createElement('tr');
        emptyRow.className = 'empty-row';
        const emptyCell = document.createElement('td');
        emptyCell.colSpan = 5;
        emptyCell.textContent = 'Chưa có tệp tin nào được lưu trữ.';
        emptyRow.appendChild(emptyCell);
        filesTbody.appendChild(emptyRow);
        return;
    }

    files.forEach((item, index) => {
        const tr = document.createElement('tr');

        const tdIndex = document.createElement('td');
        tdIndex.className = 'col-index';
        tdIndex.setAttribute('data-label', 'STT');
        tdIndex.textContent = String(index + 1);

        const tdName = document.createElement('td');
        tdName.className = 'col-name';
        tdName.setAttribute('data-label', 'Tên file');
        tdName.textContent = item.original_name;

        const tdDate = document.createElement('td');
        tdDate.setAttribute('data-label', 'Ngày upload');
        tdDate.textContent = formatDate(item.created_at);

        const tdSize = document.createElement('td');
        tdSize.setAttribute('data-label', 'Dung lượng');
        tdSize.textContent = formatBytes(item.size);

        const tdActions = document.createElement('td');
        tdActions.className = 'col-actions';
        tdActions.setAttribute('data-label', 'Thao tác');
        const actionWrap = document.createElement('div');
        actionWrap.className = 'action-group';

        const btnDownload = document.createElement('button');
        btnDownload.type = 'button';
        btnDownload.className = 'btn btn-primary btn-small';
        btnDownload.textContent = 'Tải xuống';
        btnDownload.addEventListener('click', () => {
            state.pendingAction = { type: 'download', id: item.id, name: item.original_name };
            document.getElementById('file-password-title').textContent = 'Nhập mật khẩu để tải xuống';
            document.getElementById('action-file-password').value = '';
            openModal('modal-file-password');
        });

        const btnDelete = document.createElement('button');
        btnDelete.type = 'button';
        btnDelete.className = 'btn btn-danger btn-small';
        btnDelete.textContent = 'Xóa';
        btnDelete.addEventListener('click', () => {
            state.pendingAction = { type: 'delete', id: item.id, name: item.original_name };
            document.getElementById('delete-confirm-text').textContent = 'Bạn có chắc chắn muốn xóa tệp "' + item.original_name + '" khỏi hệ thống không?';
            openModal('modal-delete-confirm');
        });

        actionWrap.appendChild(btnDownload);
        actionWrap.appendChild(btnDelete);
        tdActions.appendChild(actionWrap);

        tr.appendChild(tdIndex);
        tr.appendChild(tdName);
        tr.appendChild(tdDate);
        tr.appendChild(tdSize);
        tr.appendChild(tdActions);
        filesTbody.appendChild(tr);
    });
}

document.getElementById('btn-proceed-delete').addEventListener('click', () => {
    closeModal('modal-delete-confirm');
    document.getElementById('file-password-title').textContent = 'Nhập mật khẩu để xác nhận xóa';
    document.getElementById('action-file-password').value = '';
    openModal('modal-file-password');
});

document.getElementById('form-file-password').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.pendingAction) return;

    const password = document.getElementById('action-file-password').value;
    const { type, id, name } = state.pendingAction;
    closeModal('modal-file-password');

    if (type === 'download') {
        const res = await fetch(`/api/files/${id}/download`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + state.token
            },
            body: JSON.stringify({ password })
        });
        if (!res.ok) {
            const err = await res.json();
            showToast(err.message || 'Mật khẩu không chính xác', 'error');
            return;
        }
        const blob = await res.blob();
        const filename = decodeURIComponent(res.headers.get('X-Filename') || name);
        triggerDownload(blob, filename);
        showToast('Giải mã và tải tệp tin xuống thành công', 'success');
    } else if (type === 'delete') {
        const res = await fetch(`/api/files/${id}/delete`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + state.token
            },
            body: JSON.stringify({ password })
        });
        const data = await res.json();
        if (!res.ok) {
            showToast(data.message || 'Mật khẩu không chính xác', 'error');
            return;
        }
        loadMyFiles();
        showToast('Đã xóa tệp tin khỏi hệ thống', 'success');
    }

    state.pendingAction = null;
});

syncAuthUI();