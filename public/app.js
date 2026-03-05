document.addEventListener('DOMContentLoaded', () => {
    // State
    let allData = [];
    let selectedMasterId = null;

    // DOM Elements
    const masterTbody = document.querySelector('#master-table tbody');
    const clientTbody = document.querySelector('#client-table tbody');
    const addMasterBtn = document.getElementById('add-master-btn');
    const addClientBtn = document.getElementById('add-client-btn');
    const clientContextLabel = document.getElementById('client-context');

    const crudModal = document.getElementById('crud-modal');
    const crudForm = document.getElementById('crud-form');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const cancelModalBtn = document.getElementById('cancel-modal-btn');

    const modalTitle = document.getElementById('modal-title');
    const formId = document.getElementById('form-id');
    const formType = document.getElementById('form-type');
    const formMasterId = document.getElementById('form-master-id');
    const formName = document.getElementById('form-name');
    const formDescription = document.getElementById('form-description');

    const deleteModal = document.getElementById('delete-modal');
    const closeDeleteBtn = document.getElementById('close-delete-btn');
    const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
    const confirmDeleteBtn = document.getElementById('confirm-delete-btn');

    let recordToDeleteId = null;

    // API calls
    const API_URL = '/api';

    async function loadData() {
        try {
            const res = await fetch(`${API_URL}/data`);
            if (!res.ok) throw new Error('Failed to fetch data');
            allData = await res.json();
            renderMasters();
            renderClients();
        } catch (error) {
            console.error(error);
            alert('Error loading data from the server.');
        }
    }

    async function saveRecord(record) {
        try {
            const isEdit = !!record.id;
            const url = isEdit ? `${API_URL}/records/${record.id}` : `${API_URL}/records`;
            const method = isEdit ? 'PUT' : 'POST';

            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(record)
            });

            if (!res.ok) throw new Error('Failed to save record');
            await loadData();
            closeModal();
        } catch (error) {
            console.error(error);
            alert('Error saving record.');
        }
    }

    function openDeleteModal(id) {
        recordToDeleteId = id;
        deleteModal.classList.remove('hidden');
    }

    function closeDeleteModal() {
        recordToDeleteId = null;
        deleteModal.classList.add('hidden');
    }

    async function executeDelete() {
        if (!recordToDeleteId) return;
        const id = recordToDeleteId;
        closeDeleteModal();
        try {
            const res = await fetch(`${API_URL}/records/${id}`, { method: 'DELETE' });
            if (!res.ok) throw new Error('Failed to delete record');

            // If the deleted record was the selected master, clear selection
            if (id === selectedMasterId) {
                selectedMasterId = null;
                addClientBtn.disabled = true;
                clientContextLabel.textContent = 'Select a master to view clients';
            }

            await loadData();
        } catch (error) {
            console.error(error);
            alert('Error deleting record.');
        }
    }

    // Render logic
    function renderMasters() {
        masterTbody.innerHTML = '';
        const masters = allData.filter(d => d.type === 'master');

        masters.forEach(master => {
            const tr = document.createElement('tr');
            if (master.id === selectedMasterId) tr.classList.add('selected');

            tr.innerHTML = `
                <td>${master.id}</td>
                <td>${escapeHTML(master.name)}</td>
                <td>${escapeHTML(master.description)}</td>
            `;

            // Actions cell
            const actionsTd = document.createElement('td');
            actionsTd.className = 'actions';

            const editBtn = document.createElement('button');
            editBtn.className = 'btn btn-edit';
            editBtn.textContent = 'Edit';
            editBtn.onclick = (e) => {
                e.stopPropagation();
                openModal('Edit Master', master);
            };

            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'btn btn-delete';
            deleteBtn.textContent = 'Delete';
            deleteBtn.onclick = (e) => {
                e.stopPropagation();
                openDeleteModal(master.id);
            };

            actionsTd.appendChild(editBtn);
            actionsTd.appendChild(deleteBtn);
            tr.appendChild(actionsTd);

            // Row click to select
            tr.onclick = () => {
                selectedMasterId = master.id;
                addClientBtn.disabled = false;
                clientContextLabel.textContent = `Clients for: ${master.name}`;
                renderMasters(); // re-render to update selected class
                renderClients();
            };

            masterTbody.appendChild(tr);
        });
    }

    function renderClients() {
        clientTbody.innerHTML = '';
        if (!selectedMasterId) return;

        const clients = allData.filter(d => d.type === 'client' && d.masterId === selectedMasterId);

        clients.forEach(client => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${client.id}</td>
                <td>${escapeHTML(client.name)}</td>
                <td>${escapeHTML(client.description)}</td>
            `;

            const actionsTd = document.createElement('td');
            actionsTd.className = 'actions';

            const editBtn = document.createElement('button');
            editBtn.className = 'btn btn-edit';
            editBtn.textContent = 'Edit';
            editBtn.onclick = () => openModal('Edit Client', client);

            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'btn btn-delete';
            deleteBtn.textContent = 'Delete';
            deleteBtn.onclick = (e) => {
                e.stopPropagation();
                openDeleteModal(client.id);
            };

            actionsTd.appendChild(editBtn);
            actionsTd.appendChild(deleteBtn);
            tr.appendChild(actionsTd);

            clientTbody.appendChild(tr);
        });
    }

    // Modal Logic
    function openModal(title, record = null, defaultType = '', defaultMasterId = '') {
        modalTitle.textContent = title;

        if (record) {
            formId.value = record.id;
            formType.value = record.type;
            formMasterId.value = record.masterId || '';
            formName.value = record.name;
            formDescription.value = record.description || '';
        } else {
            formId.value = '';
            formType.value = defaultType;
            formMasterId.value = defaultMasterId;
            formName.value = '';
            formDescription.value = '';
        }

        crudModal.classList.remove('hidden');
        formName.focus();
    }

    function closeModal() {
        crudModal.classList.add('hidden');
        crudForm.reset();
    }

    // Event Listeners
    addMasterBtn.addEventListener('click', () => {
        openModal('Add New Master', null, 'master', '');
    });

    addClientBtn.addEventListener('click', () => {
        if (!selectedMasterId) return;
        openModal('Add New Client', null, 'client', selectedMasterId);
    });

    closeModalBtn.addEventListener('click', closeModal);
    cancelModalBtn.addEventListener('click', closeModal);

    crudForm.addEventListener('submit', (e) => {
        e.preventDefault();

        const record = {
            id: formId.value,
            type: formType.value,
            masterId: formMasterId.value,
            name: formName.value,
            description: formDescription.value
        };

        // Don't include empty IDs in POST
        if (!record.id) delete record.id;
        if (!record.masterId) delete record.masterId;

        saveRecord(record);
    });

    // Close modal on outside click
    crudModal.addEventListener('click', (e) => {
        if (e.target === crudModal) closeModal();
    });

    closeDeleteBtn.addEventListener('click', closeDeleteModal);
    cancelDeleteBtn.addEventListener('click', closeDeleteModal);
    confirmDeleteBtn.addEventListener('click', executeDelete);

    deleteModal.addEventListener('click', (e) => {
        if (e.target === deleteModal) closeDeleteModal();
    });

    // Utility
    function escapeHTML(str) {
        if (!str) return '';
        return str.replace(/[&<>'"]/g,
            tag => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                "'": '&#39;',
                '"': '&quot;'
            }[tag] || tag)
        );
    }

    // Init
    loadData();
});
