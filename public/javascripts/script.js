cat << 'EOF' > public / javascripts / app.js
const state = {
    token: localStorage.getItem('escloud_token') || null,
    user: JSON.parse(localStorage.getItem('escloud_user') || 'null'),
    pendingAction: null
};

const alertBox = document.getElementById('alert-box');
const navItems = document.querySelectorAll('.nav-item');
const navMyFiles = document.getElementById('nav-my-files');
const authGuestBox = document.getElementById('auth-guest-box');
const authUserBox = document.getElementById('auth-user-box');
const userFullname = document.getElementById('user-fullname');

const viewEncrypt = document.getElementById('view-encrypt');
const viewDecrypt = document.getElementById('view-decrypt');
const viewMyFiles = document.getElementById('view-my-files');

const listContainer = document.getElementById('my-files-list-container');
const uploadContainer = document.getElementById('my-files-upload-container');
const filesTbody = document.getElementById('files-tbody');

function showAlert(message, type) {
    alertBox.textContent = message;
    alertBox.className = 'alert ' + (type === 'error' ? 'alert-error' : 'alert-success');
    setTimeout(() => {
        alertBox.classList.add('hidden');
    }, 4500);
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
        if (!viewMyFiles.classList.contains('hidden')) {
            switchTab('encrypt');
        }
    }
}

document.getElementById('btn-open-login').addEventListener('click', () => openModal('modal-login'));
document.getElementById('btn-open-register').addEventListener('click', () => openModal('modal-register'));
document.getElementById('btn-open-logout').addEventListener('click', () => openModal('modal-logout'));

document.getElementById('btn-confirm-logout').addEventListener('click', () => {
    state.token = null;
    state.user = null;
    localStorage.removeItem('escloud_token');
    localStorage.removeItem('escloud_user');
    closeModal('modal-logout');
    syncAuthUI();
    showAlert('Đã đăng xuất khỏi hệ thống', 'success');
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
        showAlert(data.message || 'Đăng ký thất bại', 'error');
        return;
    }
    e.target.reset();
    closeModal('modal-register');
    showAlert('Đăng ký thành công, vui lòng đăng nhập', 'success');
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
        showAlert(data.message || 'Đăng nhập thất bại', 'error');
        return;
    }
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem('escloud_token', data.token);
    localStorage.setItem('escloud_user', JSON.stringify(data.user));
    e.target.reset();
    closeModal('modal-login');
    syncAuthUI();
    showAlert('Đăng nhập thành công', 'success');
});

document.getElementById('form-encrypt').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fileInput = document.getElementById('encrypt-file');
    const password = document.getElementById('encrypt-password').value;
    const file = fileInput.files[0];
    if (!file) return;

    if (file.name.toLowerCase().endsWith('.enc')) {
        showAlert('Không được phép tải lên tệp tin .enc để mã hóa', 'error');
        return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('password', password);

    const res = await fetch('/api/files/encrypt-download', {
        method: 'POST',
        body: formData
    });

    if (!res.ok) {
        const err = await res.json();
        showAlert(err.message || 'Mã hóa thất bại', 'error');
        return;
    }

    const blob = await res.blob();
    const filename = decodeURIComponent(res.headers.get('X-Filename') || (file.name + '.enc'));
    triggerDownload(blob, filename);
    e.target.reset();
    showAlert('Mã hóa thành công và đang tải tệp tin về máy', 'success');
});

document.getElementById('form-decrypt').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fileInput = document.getElementById('decrypt-file');
    const password = document.getElementById('decrypt-password').value;
    const file = fileInput.files[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.enc')) {
        showAlert('Chỉ được phép tải lên tệp tin có định dạng .enc để giải mã', 'error');
        return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('password', password);

    const res = await fetch('/api/files/decrypt-download', {
        method: 'POST',
        body: formData
    });

    if (!res.ok) {
        const err = await res.json();
        showAlert(err.message || 'Giải mã thất bại', 'error');
        return;
    }

    const blob = await res.blob();
    const filename = decodeURIComponent(res.headers.get('X-Filename') || file.name.replace(/\.enc$/i, ''));
    triggerDownload(blob, filename);
    e.target.reset();
    showAlert('Giải mã thành công và đang tải tệp tin gốc về máy', 'success');
});

document.getElementById('btn-switch-upload').addEventListener('click', () => {
    listContainer.classList.add('hidden');
    uploadContainer.classList.remove('hidden');
});

document.getElementById('btn-back-list').addEventListener('click', () => {
    uploadContainer.classList.add('hidden');
    listContainer.classList.remove('hidden');
    loadMyFiles();
});

document.getElementById('form-server-upload').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fileInput = document.getElementById('server-upload-file');
    const password = document.getElementById('server-upload-password').value;
    const file = fileInput.files[0];
    if (!file) return;

    if (file.name.toLowerCase().endsWith('.enc')) {
        showAlert('Không được phép tải lên tệp tin .enc để mã hóa', 'error');
        return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('password', password);

    const res = await fetch('/api/files/encrypt-upload', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + state.token },
        body: formData
    });

    const data = await res.json();
    if (!res.ok) {
        showAlert(data.message || 'Tải lên thất bại', 'error');
        return;
    }

    e.target.reset();
    uploadContainer.classList.add('hidden');
    listContainer.classList.remove('hidden');
    loadMyFiles();
    showAlert('Mã hóa và lưu trữ file lên server thành công', 'success');
});

async function loadMyFiles() {
    if (!state.token) return;
    const res = await fetch('/api/files', {
        headers: { Authorization: 'Bearer ' + state.token }
    });
    if (!res.ok) {
        showAlert('Không thể tải danh sách file', 'error');
        return;
    }
    const files = await res.json();
    filesTbody.innerHTML = '';

    if (files.length === 0) {
        const emptyRow = document.createElement('tr');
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
        tdIndex.textContent = String(index + 1);

        const tdName = document.createElement('td');
        tdName.textContent = item.original_name;

        const tdDate = document.createElement('td');
        tdDate.textContent = formatDate(item.created_at);

        const tdSize = document.createElement('td');
        tdSize.textContent = formatBytes(item.size);

        const tdActions = document.createElement('td');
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
            showAlert(err.message || 'Mật khẩu không chính xác', 'error');
            return;
        }
        const blob = await res.blob();
        const filename = decodeURIComponent(res.headers.get('X-Filename') || name);
        triggerDownload(blob, filename);
        showAlert('Giải mã và tải tệp tin xuống thành công', 'success');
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
            showAlert(data.message || 'Mật khẩu không chính xác', 'error');
            return;
        }
        loadMyFiles();
        showAlert('Đã xóa tệp tin khỏi hệ thống', 'success');
    }

    state.pendingAction = null;
});

syncAuthUI();
EOF