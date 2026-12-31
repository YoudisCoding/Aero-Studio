// AERO Studio — Workbench Controller (Zero Emoji, Custom .ico Icons, Instant Folder Browser & Inline Explorer Create)

(() => {
    const state = {
        workspaceRoot: '',
        tree: [],
        flatFiles: [],
        expandedDirs: new Set(),
        tabs: [],
        activePath: null,
        selectedTreePath: null,
        selectedTreeType: 'folder',
        autoRun: false,
        libraries: [],
        ws: null,
        terms: [],
        activeTermId: null,
        cmdHistory: [],
        cmdHistIdx: -1,
        acItems: [],
        acIndex: 0,
        acReplaceLen: 0,
        espSim: { sensorValues: {}, ledStates: {}, servoAngles: {} },
        checkTimer: null,
        inlineCreateMode: null,
        inlineCreateDir: null,
        fbCurrent: '',
        ghost: null,
        ghostDismissedAt: -1,
        esp3d: null,
        esp3dExpanded: false
    };

    const $ = id => document.getElementById(id);

    function toast(msg, type = 'info') {
        const el = document.createElement('div');
        el.className = `toast ${type}`;
        el.textContent = msg;
        $('toastStack').appendChild(el);
        setTimeout(() => el.remove(), 3000);
    }

    function setStatus(msg) {
        $('sbStatusMsg').textContent = msg;
    }

    async function api(url, opts = {}) {
        const res = await fetch(url, {
            method: opts.method || 'GET',
            headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
            body: opts.body ? JSON.stringify(opts.body) : undefined
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        return data;
    }

    function getActiveTab() {
        return state.tabs.find(t => t.path === state.activePath) || null;
    }

    function fileIconPath(type, ext, isOpen = false) {
        if (type === 'folder') return isOpen ? '/icons/folder-open.ico' : '/icons/folder.ico';
        const e = (ext || '').toLowerCase();
        if (e === '.ar') return '/icons/file-ar.ico';
        if (e === '.arl') return '/icons/file-arl.ico';
        if (e === '.arh') return '/icons/file-arh.ico';
        if (e === '.arc') return '/icons/file-arc.ico';
        return '/icons/file-text.ico';
    }

    function iconHtml(src, cls = 'ico-15') {
        return `<img src="${src}" class="ico ${cls}" alt="">`;
    }

    // ---------------- Top Native-Style Menus ----------------
    function closeAllMenus() {
        document.querySelectorAll('.dropdown').forEach(d => d.classList.add('hidden'));
        document.querySelectorAll('.menu-btn').forEach(b => b.classList.remove('open'));
    }

    document.querySelectorAll('.menu-btn[data-menu]').forEach(btn => {
        btn.addEventListener('click', e => {
            e.stopPropagation();
            const target = $(`menu-${btn.dataset.menu}`);
            const wasOpen = !target.classList.contains('hidden');
            closeAllMenus();
            if (!wasOpen) {
                target.classList.remove('hidden');
                btn.classList.add('open');
            }
        });
    });

    document.addEventListener('click', () => {
        closeAllMenus();
        $('ctxMenu').classList.add('hidden');
    });

    document.querySelectorAll('.dropdown button[data-cmd]').forEach(btn => {
        btn.addEventListener('click', () => {
            closeAllMenus();
            const c = btn.dataset.cmd;
            if (c === 'new-file') startInlineCreate('file');
            else if (c === 'new-folder') startInlineCreate('folder');
            else if (c === 'open-folder') openFolderBrowser();
            else if (c === 'save') saveActiveFile(true);
            else if (c === 'find') openFind();
            else if (c === 'autofix') applyAutoFix();
            else if (c === 'palette') openPalette('> ');
            else if (c === 'run') runActiveFile();
            else if (c === 'check') checkActiveFile(true);
            else if (c === 'build-exe') buildExeActive();
            else if (c === 'toggle-inspector') $('inspectorPanel').classList.toggle('hidden');
            else if (c === 'toggle-terminal') $('bottomPanel').classList.toggle('hidden');
            else if (c === 'new-term') { showBottomPanel('terminal'); createNewTerminal(); }
        });
    });

    // ---------------- Explorer Tree & Inline Create ----------------
    function flattenFiles(nodes, acc = []) {
        for (const n of nodes) {
            if (n.type === 'file') acc.push(n);
            else if (n.children) flattenFiles(n.children, acc);
        }
        return acc;
    }

    async function refreshTree() {
        const data = await api('/api/tree');
        state.workspaceRoot = data.root;
        state.tree = data.items || [];
        state.flatFiles = flattenFiles(state.tree);
        $('sidebarWsName').textContent = data.name || data.root;
        $('topWorkspaceLabel').textContent = `${data.name} — Dosya ara (Ctrl+P)`;
        renderTree();
    }

    function renderTree() {
        const host = $('fileTree');
        host.innerHTML = '';

        function addNodes(nodes, depth) {
            for (const n of nodes) {
                const isOpen = state.expandedDirs.has(n.path);
                const row = document.createElement('div');
                row.className = 'tree-row' + (state.activePath === n.path || state.selectedTreePath === n.path ? ' selected' : '');
                row.style.paddingLeft = `${8 + depth * 14}px`;
                row.dataset.path = n.path;
                row.dataset.type = n.type;

                const caret = n.type === 'folder' ? (isOpen ? 'v' : '>') : '';
                row.innerHTML = `<span class="tree-caret">${caret}</span>${iconHtml(fileIconPath(n.type, n.ext, isOpen), 'ico-15')}<span>${escapeHtml(n.name)}</span>`;

                row.addEventListener('click', () => {
                    state.selectedTreePath = n.path;
                    state.selectedTreeType = n.type;
                    if (n.type === 'folder') {
                        if (state.expandedDirs.has(n.path)) state.expandedDirs.delete(n.path);
                        else state.expandedDirs.add(n.path);
                        renderTree();
                    } else {
                        openFile(n.path);
                    }
                });

                row.addEventListener('contextmenu', e => {
                    e.preventDefault();
                    state.selectedTreePath = n.path;
                    state.selectedTreeType = n.type;
                    renderTree();
                    showContextMenu(e.clientX, e.clientY, n);
                });

                host.appendChild(row);
                if (n.type === 'folder' && isOpen && n.children) {
                    addNodes(n.children, depth + 1);
                }
            }
        }
        addNodes(state.tree, 0);
        if (state.tree.length === 0) {
            host.innerHTML = '<div class="empty-hint">Klasor bos. Yukaridan yeni dosya veya klasor olusturabilirsin.</div>';
        }
    }

    function getTargetFolderForCreate() {
        if (!state.selectedTreePath) return state.workspaceRoot;
        if (state.selectedTreeType === 'folder') return state.selectedTreePath;
        return state.selectedTreePath.replace(/[\\/][^\\/]+$/, '') || state.workspaceRoot;
    }

    function startInlineCreate(type, parentDir = null) {
        // Ensure explorer sidebar is visible
        document.querySelector('.act-btn[data-view="explorer"]').click();
        state.inlineCreateMode = type;
        state.inlineCreateDir = parentDir || getTargetFolderForCreate();
        const box = $('inlineCreateBox');
        const inp = $('inlineCreateInput');
        $('inlineCreateIcon').src = type === 'folder' ? '/icons/folder.ico' : '/icons/file-ar.ico';
        inp.placeholder = type === 'folder' ? 'yeni_klasor (Enter)' : 'yeni_dosya.ar (Enter)';
        inp.value = '';
        box.classList.remove('hidden');
        setTimeout(() => inp.focus(), 10);
    }

    function cancelInlineCreate() {
        state.inlineCreateMode = null;
        $('inlineCreateBox').classList.add('hidden');
    }

    async function commitInlineCreate() {
        const name = $('inlineCreateInput').value.trim();
        const type = state.inlineCreateMode;
        const dir = state.inlineCreateDir || state.workspaceRoot;
        cancelInlineCreate();
        if (!name || !type) return;
        try {
            const res = await api('/api/create', { method: 'POST', body: { parentDir: dir, name, type } });
            state.expandedDirs.add(dir);
            if (type === 'folder') state.expandedDirs.add(res.path);
            await refreshTree();
            if (type === 'file') await openFile(res.path);
            toast(`${type === 'folder' ? 'Klasor' : 'Dosya'} olusturuldu: ${name}`, 'ok');
        } catch (e) {
            toast(e.message, 'err');
        }
    }

    $('inlineCreateInput').addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); commitInlineCreate(); }
        else if (e.key === 'Escape') { e.preventDefault(); cancelInlineCreate(); }
    });
    $('inlineCreateInput').addEventListener('blur', () => {
        if ($('inlineCreateInput').value.trim()) commitInlineCreate();
        else cancelInlineCreate();
    });

    // ---------------- Modal (Template Create & Rename) ----------------
    let modalResolve = null;

    function openModal({ title, sub, placeholder, defaultValue = '', okText = 'Olustur', showExts = false }) {
        $('modalTitle').textContent = title;
        $('modalSub').textContent = sub || '';
        $('modalInput').placeholder = placeholder || '';
        $('modalInput').value = defaultValue;
        $('modalOk').textContent = okText;
        $('modalQuickExts').classList.toggle('hidden', !showExts);
        $('modalBackdrop').classList.remove('hidden');
        setTimeout(() => { $('modalInput').focus(); $('modalInput').select(); }, 15);
        return new Promise(resolve => { modalResolve = resolve; });
    }

    function closeModal(val) {
        $('modalBackdrop').classList.add('hidden');
        if (modalResolve) { const r = modalResolve; modalResolve = null; r(val); }
    }

    $('modalCancel').addEventListener('click', () => closeModal(null));
    $('modalOk').addEventListener('click', () => closeModal($('modalInput').value.trim()));
    $('modalInput').addEventListener('keydown', e => {
        if (e.key === 'Enter') closeModal($('modalInput').value.trim());
        if (e.key === 'Escape') closeModal(null);
    });
    $('modalQuickExts').querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', () => {
            const inp = $('modalInput');
            const base = inp.value.replace(/\.[a-zA-Z0-9]+$/, '') || 'yeni_dosya';
            inp.value = base + btn.dataset.ext;
            inp.focus();
        });
    });

    async function promptNewFileModal(parentDir, defaultExt = '.ar', customContent = undefined) {
        const dir = parentDir || getTargetFolderForCreate();
        const name = await openModal({
            title: 'Yeni Dosya Olustur',
            sub: dir,
            placeholder: `ornek${defaultExt}`,
            defaultValue: `yeni${defaultExt}`,
            okText: 'Olustur',
            showExts: true
        });
        if (!name) return;
        try {
            const res = await api('/api/create', { method: 'POST', body: { parentDir: dir, name, type: 'file', content: customContent } });
            state.expandedDirs.add(dir);
            await refreshTree();
            await openFile(res.path);
            toast(`Dosya olusturuldu: ${name}`, 'ok');
        } catch (e) {
            toast(e.message, 'err');
        }
    }

    async function promptRename(targetPath) {
        const oldName = targetPath.split(/[\\/]/).pop();
        const newName = await openModal({
            title: 'Yeniden Adlandir',
            sub: targetPath,
            defaultValue: oldName,
            okText: 'Kaydet'
        });
        if (!newName || newName === oldName) return;
        try {
            const res = await api('/api/rename', { method: 'POST', body: { oldPath: targetPath, newName } });
            const tab = state.tabs.find(t => t.path === targetPath);
            if (tab) {
                tab.path = res.newPath;
                tab.name = newName;
                tab.ext = '.' + (newName.split('.').pop() || '').toLowerCase();
                if (state.activePath === targetPath) state.activePath = res.newPath;
            }
            await refreshTree();
            renderTabs();
            toast(`Yeniden adlandirildi: ${newName}`, 'ok');
        } catch (e) {
            toast(e.message, 'err');
        }
    }

    async function deleteTarget(targetPath) {
        const name = targetPath.split(/[\\/]/).pop();
        if (!confirm(`"${name}" silinsin mi?`)) return;
        try {
            await api('/api/delete', { method: 'POST', body: { targetPath } });
            closeTab(targetPath);
            await refreshTree();
            toast(`Silindi: ${name}`, 'ok');
        } catch (e) {
            toast(e.message, 'err');
        }
    }

    // ---------------- Built-in Instant Folder Browser Modal (Zero Hang!) ----------------
    async function loadFolderBrowser(dirPath) {
        try {
            const q = dirPath ? `?path=${encodeURIComponent(dirPath)}` : '';
            const data = await api(`/api/browse-dirs${q}`);
            state.fbCurrent = data.current;
            $('fmPathInput').value = data.current;
            $('fmUp').disabled = !data.parent;
            $('fmUp').dataset.parent = data.parent || '';

            const quickHost = $('fmQuick');
            quickHost.innerHTML = `<div class="fm-q-title">Hizli Erisim</div>` +
                data.quick.map(item => `
                    <button class="fm-q-btn" data-p="${escapeHtml(item.path)}">
                        ${iconHtml('/icons/folder.ico', 'ico-14')}
                        <span>${escapeHtml(item.label)}</span>
                    </button>
                `).join('') +
                `<div class="fm-q-title">Suruculer</div>` +
                data.drives.map(d => `
                    <button class="fm-q-btn" data-p="${escapeHtml(d)}">
                        ${iconHtml('/icons/open-folder.ico', 'ico-14')}
                        <span>${escapeHtml(d)}</span>
                    </button>
                `).join('');
            quickHost.querySelectorAll('.fm-q-btn').forEach(b => {
                b.addEventListener('click', () => loadFolderBrowser(b.dataset.p));
            });

            const listHost = $('fmList');
            const dirsHtml = data.dirs.map(d => `
                <div class="fm-dir-row" data-p="${escapeHtml(d.path)}">
                    ${iconHtml('/icons/folder.ico', 'ico-15')}
                    <span>${escapeHtml(d.name)}</span>
                </div>
            `).join('');
            const filesHtml = (data.files || []).map(f => `
                <div class="fm-file-row" data-file="${escapeHtml(f.path)}">
                    ${iconHtml(fileIconPath('file', f.ext), 'ico-14')}
                    <span>${escapeHtml(f.name)}</span>
                </div>
            `).join('');

            if (!data.dirs.length && !(data.files && data.files.length)) {
                listHost.innerHTML = '<div class="empty-hint">Bu klasor bos. "Bu Klasoru Ac" ile secebilirsin.</div>';
            } else {
                listHost.innerHTML =
                    (dirsHtml ? `<div class="fm-sep-label">Klasorler (${data.dirs.length})</div>` + dirsHtml : '') +
                    (filesHtml ? `<div class="fm-sep-label">Dosyalar (${data.files.length})</div>` + filesHtml : '');
                listHost.querySelectorAll('.fm-dir-row').forEach(r => {
                    r.addEventListener('click', () => loadFolderBrowser(r.dataset.p));
                });
                listHost.querySelectorAll('.fm-file-row').forEach(r => {
                    r.addEventListener('click', async () => {
                        await applyWorkspaceRoot(data.current);
                        await openFile(r.dataset.file);
                    });
                });
            }
        } catch (e) {
            toast(e.message, 'err');
        }
    }

    async function openFolderBrowser() {
        $('folderBackdrop').classList.remove('hidden');
        await loadFolderBrowser(state.workspaceRoot);
    }

    function closeFolderBrowser() {
        $('folderBackdrop').classList.add('hidden');
    }

    async function applyWorkspaceRoot(newRoot) {
        try {
            const res = await api('/api/set-root', { method: 'POST', body: { root: newRoot } });
            closeFolderBrowser();
            state.expandedDirs.clear();
            state.selectedTreePath = null;
            await refreshTree();
            toast(`Proje klasoru acildi: ${res.name}`, 'ok');
            setStatus(`Klasor: ${res.name}`);
            // Also cd active terminal into new project root
            if (state.activeTermId) {
                wsSend({ type: 'input', id: state.activeTermId, data: `Set-Location "${res.root}"\n` });
            }
        } catch (e) {
            toast(e.message, 'err');
        }
    }

    $('fmClose').addEventListener('click', closeFolderBrowser);
    $('fmCancel').addEventListener('click', closeFolderBrowser);
    $('fmUp').addEventListener('click', () => {
        const p = $('fmUp').dataset.parent;
        if (p) loadFolderBrowser(p);
    });
    $('fmGo').addEventListener('click', () => loadFolderBrowser($('fmPathInput').value.trim()));
    $('fmPathInput').addEventListener('keydown', e => {
        if (e.key === 'Enter') loadFolderBrowser($('fmPathInput').value.trim());
    });
    $('fmOpenCur').addEventListener('click', () => applyWorkspaceRoot($('fmPathInput').value.trim() || state.fbCurrent));
    $('fmNewDir').addEventListener('click', async () => {
        const name = await openModal({ title: 'Yeni Klasor Olustur', sub: state.fbCurrent, placeholder: 'yeni_proje', okText: 'Olustur' });
        if (!name) return;
        try {
            const r = await api('/api/create', { method: 'POST', body: { parentDir: state.fbCurrent, name, type: 'folder' } });
            await loadFolderBrowser(r.path);
            toast(`Klasor olusturuldu: ${name}`, 'ok');
        } catch (e) {
            toast(e.message, 'err');
        }
    });
    $('fmWinDlg').addEventListener('click', async () => {
        closeFolderBrowser();
        setStatus('Windows klasor secici aciliyor...');
        try {
            const res = await api('/api/pick-folder', { method: 'POST' });
            if (!res.canceled && res.root) {
                await applyWorkspaceRoot(res.root);
            } else {
                setStatus('Hazir');
            }
        } catch (e) {
            toast(e.message, 'err');
            setStatus('Hazir');
        }
    });

    // ---------------- Context Menu ----------------
    let ctxNode = null;
    function showContextMenu(x, y, node) {
        ctxNode = node;
        const m = $('ctxMenu');
        m.style.left = Math.min(x, window.innerWidth - 190) + 'px';
        m.style.top = Math.min(y, window.innerHeight - 230) + 'px';
        m.classList.remove('hidden');
    }
    $('ctxMenu').querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', async () => {
            if (!ctxNode) return;
            const act = btn.dataset.act;
            const folder = ctxNode.type === 'folder' ? ctxNode.path : ctxNode.path.replace(/[\\/][^\\/]+$/, '');
            if (act === 'new-file') startInlineCreate('file', folder);
            else if (act === 'new-folder') startInlineCreate('folder', folder);
            else if (act === 'rename') promptRename(ctxNode.path);
            else if (act === 'delete') deleteTarget(ctxNode.path);
            else if (act === 'copy-path') { navigator.clipboard?.writeText(ctxNode.path); toast('Yol kopyalandi.'); }
            else if (act === 'run-file' && ctxNode.type === 'file') { await openFile(ctxNode.path); runActiveFile(); }
        });
    });

    // ---------------- Tabs & Code Editor ----------------
    async function openFile(filePath, focusLine = null) {
        let tab = state.tabs.find(t => t.path === filePath);
        if (!tab) {
            try {
                const data = await api(`/api/file?path=${encodeURIComponent(filePath)}`);
                tab = { path: data.path, name: data.name, ext: data.ext, content: data.content, savedContent: data.content, diagnostics: [], autoFixes: [] };
                state.tabs.push(tab);
            } catch (e) {
                toast(`Dosya acilamadi: ${e.message}`, 'err');
                return;
            }
        }
        state.activePath = tab.path;
        state.selectedTreePath = tab.path;
        state.selectedTreeType = 'file';
        renderTree();
        renderTabs();
        syncEditorFromTab(tab);
        if (focusLine) jumpToLine(focusLine);
        scheduleLiveCheck();
    }

    function closeTab(filePath) {
        const idx = state.tabs.findIndex(t => t.path === filePath);
        if (idx === -1) return;
        state.tabs.splice(idx, 1);
        if (state.activePath === filePath) {
            const next = state.tabs[Math.min(idx, state.tabs.length - 1)] || null;
            state.activePath = next ? next.path : null;
            if (next) syncEditorFromTab(next);
            else showWelcome();
        }
        renderTabs();
    }

    function showWelcome() {
        $('welcomeView').classList.remove('hidden');
        $('editorStage').classList.add('hidden');
        $('autofixBanner').classList.add('hidden');
        $('breadcrumbText').textContent = 'Baslangic';
        $('sbLang').textContent = 'AERO';
        $('inspectorTitle').textContent = 'DENETCI';
        $('inspectorBody').innerHTML = '<div class="empty-hint">Bir dosya secildiginde yapi, guvenlik veya donanim bilgileri burada gorunur.</div>';
    }

    function renderTabs() {
        const bar = $('tabBar');
        bar.innerHTML = '';
        for (const t of state.tabs) {
            const dirty = t.content !== t.savedContent;
            const el = document.createElement('div');
            el.className = 'tab' + (t.path === state.activePath ? ' active' : '');
            el.innerHTML = `${iconHtml(fileIconPath('file', t.ext), 'ico-14')}<span>${escapeHtml(t.name)}</span>${dirty ? '<span class="tab-dirty"></span>' : ''}<button class="tab-close" title="Kapat">${iconHtml('/icons/close.ico', 'ico-12')}</button>`;
            el.addEventListener('click', e => {
                if (e.target.closest('.tab-close')) { closeTab(t.path); return; }
                state.activePath = t.path;
                renderTabs();
                syncEditorFromTab(t);
                scheduleLiveCheck();
            });
            bar.appendChild(el);
        }
    }

    function syncEditorFromTab(tab) {
        $('welcomeView').classList.add('hidden');
        $('editorStage').classList.remove('hidden');
        const input = $('codeInput');
        if (input.value !== tab.content) input.value = tab.content;
        const rel = tab.path.startsWith(state.workspaceRoot)
            ? tab.path.slice(state.workspaceRoot.length).replace(/^[\\/]/, '').split(/[\\/]/).join(' / ')
            : tab.path;
        $('breadcrumbText').textContent = `${$('sidebarWsName').textContent} / ${rel}`;
        const langMap = { '.ar': 'AERO', '.arl': 'AERO Library', '.arh': 'AERO Hardware', '.arc': 'AERO Build' };
        $('sbLang').textContent = langMap[tab.ext] || (tab.ext.toUpperCase() || 'Metin');
        updateEditorRender();
        updateInspector(tab);
    }

    function updateEditorRender() {
        const tab = getActiveTab();
        if (!tab) return;
        const input = $('codeInput');
        const code = input.value;
        tab.content = code;

        const pos = input.selectionStart || 0;
        if (state.ghostDismissedAt !== pos) {
            state.ghost = window.AeroEditorEngine.predictInline(code, pos, tab.name, state.libraries);
        } else {
            state.ghost = null;
        }
        $('ghostHint').classList.toggle('hidden', !state.ghost);

        $('codeHighlightInner').innerHTML = window.AeroEditorEngine.highlightCode(code, tab.diagnostics || [], state.ghost);

        const before = code.slice(0, pos);
        const curLine = before.split('\n').length;
        const curCol = pos - before.lastIndexOf('\n');
        $('sbCursor').textContent = `Satir ${curLine}, Sutun ${curCol}`;

        const lineHeight = 21;
        $('activeLineBg').style.top = `${10 + (curLine - 1) * lineHeight - input.scrollTop}px`;
        updateDiagTooltip(tab, curLine, input.scrollTop);

        const lineCount = code.split('\n').length;
        const errLines = new Set((tab.diagnostics || []).filter(d => d.severity === 'error').map(d => d.line));
        const warnLines = new Set((tab.diagnostics || []).filter(d => d.severity === 'warning').map(d => d.line));
        let gutterHtml = '';
        for (let i = 1; i <= lineCount; i++) {
            let cls = 'gutter-line';
            if (i === curLine) cls += ' active';
            if (errLines.has(i)) cls += ' has-err';
            else if (warnLines.has(i)) cls += ' has-warn';
            gutterHtml += `<div class="${cls}">${i}</div>`;
        }
        $('lineGutter').innerHTML = gutterHtml;
        $('lineGutter').scrollTop = input.scrollTop;
        window.AeroEditorEngine.drawMinimap($('minimap'), code, curLine);
    }

    function jumpToLine(lineNum) {
        const input = $('codeInput');
        const lines = input.value.split('\n');
        let offset = 0;
        for (let i = 0; i < Math.min(lineNum - 1, lines.length - 1); i++) offset += lines[i].length + 1;
        input.focus();
        input.setSelectionRange(offset, offset);
        input.scrollTop = Math.max(0, (lineNum - 6) * 21);
        syncScroll();
        updateEditorRender();
    }

    function syncScroll() {
        const input = $('codeInput');
        $('codeHighlight').scrollTop = input.scrollTop;
        $('codeHighlight').scrollLeft = input.scrollLeft;
        $('lineGutter').scrollTop = input.scrollTop;
        const before = input.value.slice(0, input.selectionStart || 0);
        const curLine = before.split('\n').length;
        $('activeLineBg').style.top = `${10 + (curLine - 1) * 21 - input.scrollTop}px`;
    }

    const codeInput = $('codeInput');
    codeInput.addEventListener('scroll', syncScroll);
    codeInput.addEventListener('click', () => { hideAutocomplete(); updateEditorRender(); });
    codeInput.addEventListener('keyup', e => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) updateEditorRender();
    });
    codeInput.addEventListener('input', () => {
        updateEditorRender();
        renderTabs();
        triggerAutocomplete(false);
        scheduleLiveCheck();
    });

    const PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"' };
    codeInput.addEventListener('keydown', e => {
        if (!$('acPopup').classList.contains('hidden')) {
            if (e.key === 'ArrowDown') { e.preventDefault(); state.acIndex = (state.acIndex + 1) % state.acItems.length; renderAutocomplete(); return; }
            if (e.key === 'ArrowUp') { e.preventDefault(); state.acIndex = (state.acIndex - 1 + state.acItems.length) % state.acItems.length; renderAutocomplete(); return; }
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); acceptAutocomplete(state.acIndex); return; }
            if (e.key === 'Escape') { e.preventDefault(); hideAutocomplete(); return; }
        }
        if (e.ctrlKey && e.code === 'Space') { e.preventDefault(); triggerAutocomplete(true); return; }

        // Accept or dismiss inline Ghost-Text prediction!
        if (e.key === 'Escape' && state.ghost) {
            e.preventDefault();
            state.ghostDismissedAt = codeInput.selectionStart;
            state.ghost = null;
            updateEditorRender();
            return;
        }
        if (e.key === 'Tab' && !e.shiftKey && state.ghost && codeInput.selectionStart === codeInput.selectionEnd) {
            e.preventDefault();
            const pos = codeInput.selectionStart;
            const ins = state.ghost.text;
            codeInput.value = codeInput.value.slice(0, pos) + ins + codeInput.value.slice(pos);
            const nextPos = pos + ins.length;
            codeInput.setSelectionRange(nextPos, nextPos);
            state.ghost = null;
            state.ghostDismissedAt = -1;
            hideAutocomplete();
            updateEditorRender();
            renderTabs();
            scheduleLiveCheck();
            return;
        }

        const start = codeInput.selectionStart;
        const end = codeInput.selectionEnd;
        const val = codeInput.value;

        if (e.key === 'Tab') {
            e.preventDefault();
            if (e.shiftKey) {
                const lineStart = val.lastIndexOf('\n', start - 1) + 1;
                if (val.slice(lineStart, lineStart + 4) === '    ') {
                    codeInput.value = val.slice(0, lineStart) + val.slice(lineStart + 4);
                    codeInput.setSelectionRange(Math.max(lineStart, start - 4), Math.max(lineStart, end - 4));
                }
            } else {
                codeInput.value = val.slice(0, start) + '    ' + val.slice(end);
                codeInput.setSelectionRange(start + 4, start + 4);
            }
            updateEditorRender(); renderTabs();
            return;
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            const lineStart = val.lastIndexOf('\n', start - 1) + 1;
            const currentLine = val.slice(lineStart, start);
            const indent = (currentLine.match(/^(\s*)/) || ['', ''])[1];
            const extra = currentLine.trimEnd().endsWith(':') ? '    ' : '';
            const insert = '\n' + indent + extra;
            codeInput.value = val.slice(0, start) + insert + val.slice(end);
            codeInput.setSelectionRange(start + insert.length, start + insert.length);
            updateEditorRender(); renderTabs();
            return;
        }
        if (e.key === 'Backspace' && start === end && start >= 4) {
            const lineStart = val.lastIndexOf('\n', start - 1) + 1;
            const beforeCursor = val.slice(lineStart, start);
            if (beforeCursor.length >= 4 && /^\s+$/.test(beforeCursor) && beforeCursor.length % 4 === 0) {
                e.preventDefault();
                codeInput.value = val.slice(0, start - 4) + val.slice(start);
                codeInput.setSelectionRange(start - 4, start - 4);
                updateEditorRender(); renderTabs();
                return;
            }
        }
        if (PAIRS[e.key] && start === end) {
            const nextChar = val[start] || '';
            if (e.key === '"' && nextChar === '"') { e.preventDefault(); codeInput.setSelectionRange(start + 1, start + 1); return; }
            if (!nextChar || /[\s)\]}:,]/.test(nextChar)) {
                e.preventDefault();
                codeInput.value = val.slice(0, start) + e.key + PAIRS[e.key] + val.slice(end);
                codeInput.setSelectionRange(start + 1, start + 1);
                updateEditorRender(); renderTabs();
                return;
            }
        }
    });

    function triggerAutocomplete(force) {
        const pos = codeInput.selectionStart;
        const { replaceLen, items } = window.AeroEditorEngine.getCompletions(codeInput.value, pos, state.libraries);
        if (items.length === 0 || (!force && replaceLen === 0 && codeInput.value[pos - 1] !== '.')) {
            hideAutocomplete();
            return;
        }
        state.acItems = items;
        state.acIndex = 0;
        state.acReplaceLen = replaceLen;
        const before = codeInput.value.slice(0, pos);
        const lines = before.split('\n');
        const row = lines.length;
        const col = lines[lines.length - 1].length;
        const popup = $('acPopup');
        popup.style.top = Math.min(10 + row * 21 - codeInput.scrollTop + 4, $('editorStage').clientHeight - 150) + 'px';
        popup.style.left = Math.min(62 + col * 8.2 - codeInput.scrollLeft, $('editorStage').clientWidth - 330) + 'px';
        popup.classList.remove('hidden');
        renderAutocomplete();
    }

    function renderAutocomplete() {
        const popup = $('acPopup');
        popup.innerHTML = state.acItems.map((it, i) => `
            <div class="ac-item ${i === state.acIndex ? 'active' : ''}" data-idx="${i}">
                <div><div class="ac-label">${escapeHtml(it.label)}</div><div class="ac-doc">${escapeHtml(it.doc || '')}</div></div>
                <span class="ac-kind">${escapeHtml(it.kind)}</span>
            </div>
        `).join('');
        popup.querySelectorAll('.ac-item').forEach(el => {
            el.addEventListener('mousedown', e => { e.preventDefault(); acceptAutocomplete(Number(el.dataset.idx)); });
        });
    }

    function acceptAutocomplete(idx) {
        const item = state.acItems[idx];
        if (!item) return;
        const pos = codeInput.selectionStart;
        const val = codeInput.value;
        const cutStart = pos - state.acReplaceLen;
        codeInput.value = val.slice(0, cutStart) + item.insert + val.slice(pos);
        const newPos = cutStart + item.insert.length;
        codeInput.setSelectionRange(newPos, newPos);
        hideAutocomplete();
        codeInput.focus();
        updateEditorRender();
        renderTabs();
    }
    function hideAutocomplete() { $('acPopup').classList.add('hidden'); }

    // ---------------- Save / Check / Auto-Fix / Run / Build ----------------
    async function saveActiveFile(allowAutoRun = true) {
        const tab = getActiveTab();
        if (!tab) return false;
        try {
            await api('/api/file', { method: 'POST', body: { path: tab.path, content: tab.content } });
            tab.savedContent = tab.content;
            renderTabs();
            setStatus(`Kaydedildi: ${tab.name}`);
            await checkActiveFile(false);
            if (allowAutoRun && state.autoRun) runActiveFile();
            return true;
        } catch (e) {
            toast(`Kaydetme hatasi: ${e.message}`, 'err');
            return false;
        }
    }

    function updateDiagTooltip(tab, curLine, scrollTop) {
        const tip = $('diagTip');
        const lineDiags = (tab.diagnostics || []).filter(d => d.line === curLine);
        if (!lineDiags.length) {
            tip.classList.add('hidden');
            return;
        }
        const primary = lineDiags.find(d => d.severity === 'error') || lineDiags[0];
        const hasFix = (tab.autoFixes || []).some(f => f.line === curLine) || (tab.autoFixes || []).length > 0;
        tip.className = `diag-tip ${primary.severity === 'error' ? 'is-err' : 'is-warn'}`;
        tip.style.top = Math.max(8, Math.min(10 + curLine * 21 - scrollTop + 6, $('editorStage').clientHeight - 66)) + 'px';
        tip.style.left = '66px';
        tip.innerHTML = `
            <div>
                <div><strong>${primary.severity === 'error' ? 'Hata' : 'Uyari'} (Satir ${curLine}):</strong> ${escapeHtml(primary.message)}</div>
                ${primary.suggestion ? `<div class="diag-tip-sub">${escapeHtml(primary.suggestion)}</div>` : ''}
            </div>
            ${hasFix ? '<button class="diag-tip-fix" id="btnTipFix">Auto-Fix</button>' : ''}
        `;
        $('btnTipFix')?.addEventListener('click', () => applyAutoFix());
    }

    function scheduleLiveCheck() {
        if (state.checkTimer) clearTimeout(state.checkTimer);
        state.checkTimer = setTimeout(async () => {
            const tab = getActiveTab();
            if (!tab) return;
            updateInspector(tab);
            try {
                const res = await api('/api/check', {
                    method: 'POST',
                    body: { path: tab.path, content: tab.content, liveOnly: true }
                });
                if (getActiveTab()?.path !== tab.path) return;
                tab.diagnostics = res.diagnostics || [];
                tab.autoFixes = res.autoFixes || [];
                renderProblems(tab);
                updateAutoFixBanner(tab);
                updateEditorRender();
            } catch (_) {}
        }, 420);
    }

    function updateAutoFixBanner(tab) {
        const fixes = tab?.autoFixes || [];
        const banner = $('autofixBanner');
        if (fixes.length > 0) {
            $('autofixBannerText').textContent = `${fixes.length} otomatik duzeltme onerisi: ${fixes[0].message}`;
            banner.classList.remove('hidden');
        } else {
            banner.classList.add('hidden');
        }
    }

    async function checkActiveFile(showToast = true) {
        const tab = getActiveTab();
        if (!tab) return;
        setStatus('Kontrol ediliyor...');
        try {
            const res = await api('/api/check', { method: 'POST', body: { path: tab.path, content: tab.content } });
            tab.diagnostics = res.diagnostics || [];
            tab.autoFixes = res.autoFixes || [];
            tab.arlInfo = res.arlInfo || null;
            tab.arhInfo = res.arhInfo || null;
            $('outputLog').textContent = res.output;
            renderProblems(tab);
            updateAutoFixBanner(tab);
            updateEditorRender();
            updateInspector(tab);
            setStatus(res.ok ? `${tab.name} — hatasiz` : `${tab.diagnostics.length} sorun bulundu`);
            if (showToast) toast(res.ok ? 'Check basarili.' : `${tab.diagnostics.length} sorun bulundu.`, res.ok ? 'ok' : 'err');
        } catch (e) {
            toast(`Check hatasi: ${e.message}`, 'err');
        }
    }

    async function applyAutoFix() {
        const tab = getActiveTab();
        if (!tab) return;
        try {
            const res = await api('/api/autofix', { method: 'POST', body: { path: tab.path, content: tab.content } });
            if (!res.changed) { toast('Otomatik duzeltilecek bir sorun yok.', 'ok'); return; }
            tab.content = res.fixedCode;
            codeInput.value = res.fixedCode;
            tab.autoFixes = [];
            updateEditorRender(); renderTabs(); updateAutoFixBanner(tab);
            await saveActiveFile(false);
            toast(`${res.fixes.length} sorun duzeltildi.`, 'ok');
        } catch (e) {
            toast(`Auto-Fix hatasi: ${e.message}`, 'err');
        }
    }

    async function runActiveFile() {
        const tab = getActiveTab();
        if (!tab) { toast('Calistirmak icin once bir dosya ac.', 'err'); return; }
        await saveActiveFile(false);
        showBottomPanel('terminal');
        if (!state.activeTermId) createNewTerminal();
        wsSend({ type: 'run_aero', id: state.activeTermId, file: tab.path });
        $('termCmdInput').focus();
        setStatus(`Calistiriliyor: ${tab.name}`);
    }

    async function buildExeActive() {
        const tab = getActiveTab();
        if (!tab) return;
        await saveActiveFile(false);
        showBottomPanel('output');
        $('outputLog').textContent = `${tab.name} derleniyor...\n`;
        setStatus('Derleniyor...');
        try {
            const res = await api('/api/build-exe', { method: 'POST', body: { path: tab.path } });
            $('outputLog').textContent = res.output;
            await refreshTree();
            toast(res.ok ? 'Derleme tamamlandi.' : 'Derleme hatasi (Cikti sekmesine bak).', res.ok ? 'ok' : 'err');
            setStatus(res.ok ? 'Derleme tamamlandi' : 'Derleme hatasi');
        } catch (e) {
            $('outputLog').textContent += `\nHata: ${e.message}`;
            toast(e.message, 'err');
        }
    }

    function renderProblems(tab) {
        const list = $('problemsList');
        const diags = tab?.diagnostics || [];
        const errs = diags.filter(d => d.severity === 'error').length;
        const warns = diags.filter(d => d.severity === 'warning').length;
        $('probCount').textContent = String(diags.length);
        $('sbErrors').textContent = `${errs} hata, ${warns} uyari`;
        if (!diags.length) { list.innerHTML = '<div class="empty-hint">Sorun tespit edilmedi.</div>'; return; }
        list.innerHTML = diags.map(d => `
            <div class="prob-row ${d.severity === 'warning' ? 'warn' : ''}" data-line="${d.line}">
                <div><div class="prob-msg">${escapeHtml(d.message)}</div>${d.suggestion ? `<div class="prob-loc">Oneri: ${escapeHtml(d.suggestion)}</div>` : ''}</div>
                <span class="prob-loc">Satir ${d.line}:${d.col || 1}</span>
            </div>
        `).join('');
        list.querySelectorAll('.prob-row').forEach(r => r.addEventListener('click', () => jumpToLine(Number(r.dataset.line))));
    }

    // ---------------- Inspector (.ar / .arl / .arh) ----------------
    async function updateInspector(tab) {
        if (!tab) return;
        const body = $('inspectorBody');
        if (tab.ext !== '.arh') destroyEsp3d();

        if (tab.ext === '.arl') {
            $('inspectorTitle').textContent = 'ARL GUVENLIK DENETIMI';
            const res = await api('/api/check', { method: 'POST', body: { path: tab.path, content: tab.content } }).catch(() => null);
            const info = res?.arlInfo;
            if (!info) return;
            const shieldIco = info.status === 'SAFE' ? '/icons/shield-ok.ico' : info.status === 'SCOPED' ? '/icons/shield-warn.ico' : '/icons/shield-block.ico';
            const shieldText = info.status === 'SAFE' ? 'Guvenli — Izin gerekmiyor' : info.status === 'SCOPED' ? `Beyanli izin: ${info.declaredCaps.join(', ')}` : 'Engellendi — Guvenlik ihlali';

            body.innerHTML = `
                <div class="sec-shield ${info.status}">${iconHtml(shieldIco, 'ico-16')}<span>${escapeHtml(shieldText)}</span></div>
                <div class="insp-card">
                    <h4>Kutuphane <span>v${escapeHtml(info.version)}</span></h4>
                    <div style="font-size:12px;color:var(--text-1);display:flex;flex-direction:column;gap:3px">
                        <div><strong>Ad:</strong> ${escapeHtml(info.name)}</div>
                        <div><strong>Yazar:</strong> ${escapeHtml(info.author)}</div>
                        <div><strong>Kaynak:</strong> Acik kaynak (zorunlu)</div>
                        <div style="font-family:var(--font-code);font-size:10.5px;color:var(--text-2);word-break:break-all">SHA-256: ${info.sha256.slice(0, 28)}...</div>
                    </div>
                    <button class="flat-row-btn" id="btnInstallThisArl" style="justify-content:center;margin-top:4px">
                        ${iconHtml('/icons/library.ico', 'ico-14')}<span>C:\\AERO\\Libraries icine kur</span>
                    </button>
                </div>
                ${info.violations.length ? `<div class="insp-card" style="border-color:var(--red)"><h4 style="color:var(--red)">Ihlaller</h4>${info.violations.map(v => `<div style="font-size:11.5px;color:var(--red)">- ${escapeHtml(v.code)}: ${escapeHtml(v.message)}</div>`).join('')}</div>` : ''}
                ${info.warnings.length ? `<div class="insp-card" style="border-color:var(--amber)"><h4 style="color:var(--amber)">Uyarilar</h4>${info.warnings.map(w => `<div style="font-size:11.5px;color:var(--amber)">- ${escapeHtml(w)}</div>`).join('')}</div>` : ''}
                <div class="insp-card">
                    <h4>Disa Acik Fonksiyonlar (${info.exports.length})</h4>
                    ${info.exports.length ? info.exports.map(f => `<div class="outline-item"><span>fn ${escapeHtml(f.name)}(${escapeHtml(f.params)})</span><span style="color:var(--green)">${escapeHtml(f.ret)}</span></div>`).join('') : '<div class="empty-hint">export fn yok</div>'}
                </div>
            `;
            $('btnInstallThisArl')?.addEventListener('click', async () => {
                try {
                    const r = await api('/api/libraries/install', { method: 'POST', body: { path: tab.path, content: tab.content } });
                    state.libraries = r.libraries || [];
                    renderLibrariesSidebar();
                    toast(`${r.info.name}.arl kuruldu. Artik "use ${r.info.name}" kullanabilirsin.`, 'ok');
                } catch (e) { toast(e.message, 'err'); }
            });
            return;
        }

        if (tab.ext === '.arh') {
            $('inspectorTitle').textContent = 'ARH DONANIM PANELI';
            const info = await api('/api/arh/inspect', { method: 'POST', body: { content: tab.content } }).catch(() => null);
            if (!info) return;
            $('sidebarComPorts').textContent = info.comPorts.length ? info.comPorts.join(', ') : 'Bagli COM port yok';
            if (info.target.startsWith('esp32')) renderEsp32Simulator(body, info);
            else if (info.target === 'gpu') renderGpuInspector(body, info);
            else renderBareMetalInspector(body, info);
            return;
        }

        $('inspectorTitle').textContent = 'ANAHAT';
        const fns = [], uses = [];
        tab.content.split('\n').forEach((l, i) => {
            const fm = l.match(/^\s*(?:export\s+)?fn\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)/);
            if (fm) fns.push({ name: fm[1], params: fm[2], line: i + 1 });
            const um = l.match(/^\s*use\s+([^\r\n#\/]+)/);
            if (um) uses.push(um[1].trim());
        });
        body.innerHTML = `
            <div class="insp-card">
                <h4>Fonksiyonlar (${fns.length})</h4>
                ${fns.length ? fns.map(f => `<div class="outline-item" data-line="${f.line}"><span>fn ${escapeHtml(f.name)}(${escapeHtml(f.params)})</span><span style="color:var(--text-2)">:${f.line}</span></div>`).join('') : '<div class="empty-hint">Fonksiyon yok</div>'}
            </div>
            <div class="insp-card">
                <h4>Bagimli Moduller (${uses.length})</h4>
                ${uses.length ? uses.map(u => `<div class="outline-item"><span>${escapeHtml(u)}</span></div>`).join('') : '<div class="empty-hint">Modul yok</div>'}
            </div>
            <div class="insp-card">
                <h4>Islemler</h4>
                <button class="flat-row-btn" id="inspRun">${iconHtml('/icons/play.ico', 'ico-14')}<span>Calistir (F5)</span></button>
                <button class="flat-row-btn" id="inspFix">${iconHtml('/icons/fix.ico', 'ico-14')}<span>Auto-Fix</span></button>
                <button class="flat-row-btn" id="inspExe">${iconHtml('/icons/build.ico', 'ico-14')}<span>.exe Derle</span></button>
            </div>
        `;
        body.querySelectorAll('.outline-item[data-line]').forEach(el => el.addEventListener('click', () => jumpToLine(Number(el.dataset.line))));
        $('inspRun')?.addEventListener('click', runActiveFile);
        $('inspFix')?.addEventListener('click', applyAutoFix);
        $('inspExe')?.addEventListener('click', buildExeActive);
    }

    function destroyEsp3d() {
        if (state.esp3d) {
            try { state.esp3d.destroy(); } catch (_) {}
            state.esp3d = null;
        }
    }

    function renderEsp32Simulator(body, info) {
        const sensors = info.pins.filter(p => ['sensor', 'in', 'adc'].includes(p.mode));
        const leds = info.pins.filter(p => ['out', 'pwm'].includes(p.mode));
        const servos = info.pins.filter(p => p.mode === 'servo');
        sensors.forEach(s => { if (state.espSim.sensorValues[s.name] === undefined) state.espSim.sensorValues[s.name] = 35; });

        // Manual demo controls when file only has `target esp32` without pins yet
        if (state.espSim.manualLed === undefined) state.espSim.manualLed = false;
        if (state.espSim.manualServo === undefined) state.espSim.manualServo = 0;

        function computeState() {
            leds.forEach(l => state.espSim.ledStates[l.name] = false);
            servos.forEach(s => state.espSim.servoAngles[s.name] = 0);
            let hits = 0;
            for (const r of info.rules) {
                const val = Number(state.espSim.sensorValues[r.sensor] ?? 0);
                const thr = Number(r.threshold);
                const ok = (r.op === '<' && val < thr) || (r.op === '<=' && val <= thr) || (r.op === '>' && val > thr) || (r.op === '>=' && val >= thr) || (r.op === '==' && val === thr) || (r.op === '!=' && val !== thr);
                if (ok) {
                    hits++;
                    for (const act of r.actions) {
                        const lm = act.match(/^([a-zA-Z_]\w*)\s*=\s*(ON|OFF|HIGH|LOW|1|0)/);
                        if (lm) state.espSim.ledStates[lm[1]] = ['ON', 'HIGH', '1'].includes(lm[2]);
                        const sm = act.match(/^([a-zA-Z_]\w*)\.angle\s*\(\s*(\d+)\s*\)/);
                        if (sm) state.espSim.servoAngles[sm[1]] = Math.max(0, Math.min(180, Number(sm[2])));
                    }
                }
            }
            const firstLed = leds.length ? !!state.espSim.ledStates[leds[0].name] : !!state.espSim.manualLed;
            const firstAngle = servos.length ? Number(state.espSim.servoAngles[servos[0].name] || 0) : Number(state.espSim.manualServo || 0);
            const firstSensor = sensors.length ? Number(state.espSim.sensorValues[sensors[0].name] ?? 35) : 45;
            return { hits, firstLed, firstAngle, firstSensor };
        }

        const st0 = computeState();
        destroyEsp3d();

        body.innerHTML = `
            <div class="insp-card">
                <h4>3D ESP32 Calisma Tezgahi <span>${escapeHtml(info.targetArg)}</span></h4>
                <div class="esp32-stage">
                    <div class="esp32-canvas-wrap ${state.esp3dExpanded ? 'expanded' : ''}" id="esp3dWrap" title="Sol tik surukle: 360 dondur | Tekerlek: yakinlastir">
                        <canvas id="esp3dCanvas" class="esp32-canvas"></canvas>
                    </div>
                    <div class="esp32-cam-bar">
                        <button class="cam-btn" data-cam="iso">Izometrik</button>
                        <button class="cam-btn" data-cam="top">Ustten</button>
                        <button class="cam-btn" data-cam="side">Yandan</button>
                        <button class="cam-btn" data-cam="spin">Dondur</button>
                        <button class="cam-btn" id="btnEspExpand">${state.esp3dExpanded ? 'Kucult' : 'Buyut'}</button>
                    </div>
                    <div class="esp32-hud-row">
                        <span>LED: <span id="hudLed" class="${st0.firstLed ? 'esp32-badge-on' : 'esp32-badge-off'}">${st0.firstLed ? 'ACIK' : 'KAPALI'}</span></span>
                        <span>SG90: <strong id="hudServo">${st0.firstAngle} deg</strong></span>
                        <span id="hudHits" style="color:${st0.hits ? 'var(--green)' : 'var(--text-2)'}">${st0.hits ? st0.hits + ' kural aktif' : 'Hazir'}</span>
                    </div>
                    ${sensors.length ? sensors.map(s => `
                        <div class="slider-row">
                            <div style="display:flex;justify-content:space-between">
                                <span>HC-SR04 ${escapeHtml(s.name)} (GPIO ${s.gpio})</span>
                                <strong id="sval_${escapeHtml(s.name)}">${state.espSim.sensorValues[s.name]} cm</strong>
                            </div>
                            <input type="range" min="0" max="100" value="${state.espSim.sensorValues[s.name]}" data-sensor="${escapeHtml(s.name)}">
                        </div>
                    `).join('') : `
                        <div class="slider-row">
                            <div style="display:flex;justify-content:space-between">
                                <span>Servo Test Acisi (SG90)</span>
                                <strong id="sval_manual_servo">${state.espSim.manualServo} deg</strong>
                            </div>
                            <input type="range" min="0" max="180" value="${state.espSim.manualServo}" id="slManualServo">
                        </div>
                        <div style="display:flex;gap:5px">
                            <button class="cam-btn" id="btnManualLed" style="flex:1">LED Ac / Kapat</button>
                            <button class="cam-btn" id="btnInsertPins" style="flex:1;border-color:var(--accent);color:var(--accent)">+ Ornek Pinleri Ekle</button>
                        </div>
                    `}
                </div>
            </div>
            <div class="insp-card">
                <h4>Pin Haritasi (${info.pins.length})</h4>
                ${info.pins.map(p => `<div class="outline-item"><span>${escapeHtml(p.name)} (${p.mode})</span><span style="color:var(--amber)">GPIO ${p.gpio}</span></div>`).join('') || '<div class="empty-hint">Kodda henuz pin tanimi yok (yukaridan "+ Ornek Pinleri Ekle" ile dene)</div>'}
            </div>
            <div class="insp-card">
                <h4>COM Portlar &amp; Donanim Ciktisi</h4>
                <div class="com-list">${info.comPorts.length ? info.comPorts.join(', ') : 'Bagli fiziksel ESP32 yok (3D Simulasyon aktif)'}</div>
            </div>
        `;

        const canvas = $('esp3dCanvas');
        if (canvas && window.Aero3DEsp32) {
            state.esp3d = window.Aero3DEsp32.mount(canvas, {
                ledOn: st0.firstLed,
                servoAngle: st0.firstAngle,
                sensorVal: st0.firstSensor,
                hasLed: leds.length > 0 || true,
                hasServo: servos.length > 0 || true,
                hasSensor: sensors.length > 0,
                activeGpios: info.pins.map(p => p.gpio)
            });
        }

        function syncHudAnd3D() {
            const st = computeState();
            const hl = $('hudLed');
            if (hl) { hl.textContent = st.firstLed ? 'ACIK' : 'KAPALI'; hl.className = st.firstLed ? 'esp32-badge-on' : 'esp32-badge-off'; }
            const hs = $('hudServo');
            if (hs) hs.textContent = `${st.firstAngle} deg`;
            const hh = $('hudHits');
            if (hh) { hh.textContent = st.hits ? `${st.hits} kural aktif` : 'Hazir'; hh.style.color = st.hits ? 'var(--green)' : 'var(--text-2)'; }
            state.esp3d?.update({
                ledOn: st.firstLed,
                servoAngle: st.firstAngle,
                sensorVal: st.firstSensor,
                hasSensor: sensors.length > 0,
                activeGpios: info.pins.map(p => p.gpio)
            });
        }

        body.querySelectorAll('.cam-btn[data-cam]').forEach(b => {
            b.addEventListener('click', () => state.esp3d?.setView(b.dataset.cam));
        });
        $('btnEspExpand')?.addEventListener('click', () => {
            state.esp3dExpanded = !state.esp3dExpanded;
            $('esp3dWrap')?.classList.toggle('expanded', state.esp3dExpanded);
            $('btnEspExpand').textContent = state.esp3dExpanded ? 'Kucult' : 'Buyut';
            if (state.esp3dExpanded && $('inspectorPanel').getBoundingClientRect().width < 410) {
                $('inspectorPanel').style.width = '420px';
            }
        });
        body.querySelectorAll('input[data-sensor]').forEach(sl => {
            sl.addEventListener('input', () => {
                state.espSim.sensorValues[sl.dataset.sensor] = Number(sl.value);
                const lbl = $(`sval_${sl.dataset.sensor}`);
                if (lbl) lbl.textContent = `${sl.value} cm`;
                syncHudAnd3D();
            });
        });
        $('slManualServo')?.addEventListener('input', e => {
            state.espSim.manualServo = Number(e.target.value);
            const lbl = $('sval_manual_servo');
            if (lbl) lbl.textContent = `${e.target.value} deg`;
            syncHudAnd3D();
        });
        $('btnManualLed')?.addEventListener('click', () => {
            state.espSim.manualLed = !state.espSim.manualLed;
            syncHudAnd3D();
        });
        $('btnInsertPins')?.addEventListener('click', () => {
            const tab = getActiveTab();
            if (!tab) return;
            const starter = `target esp32("COM3")\n\npin led = out(2)\npin kol = servo(9)\npin mesafe = sensor(12)\n\nwhen mesafe < 25:\n    led = ON\n    kol.angle(90)\n`;
            tab.content = starter;
            codeInput.value = starter;
            updateEditorRender();
            renderTabs();
            scheduleLiveCheck();
        });
    }

    function renderGpuInspector(body, info) {
        const count = info.gpuLoops[0]?.count || 1000000;
        body.innerHTML = `
            <div class="insp-card">
                <h4>GPU Paralel Compute</h4>
                <div style="font-size:12px;color:var(--text-1)">gpu loop sayisi: <strong>${info.gpuLoops.length}</strong> (${count.toLocaleString('tr-TR')})</div>
                <button class="flat-row-btn" id="btnRunGpuBench" style="justify-content:center">${iconHtml('/icons/gpu.ico', 'ico-14')}<span>CPU vs GPU Testi</span></button>
                <div id="gpuBenchOut" class="bench-bar-wrap"></div>
            </div>
        `;
        $('btnRunGpuBench').addEventListener('click', async () => {
            $('gpuBenchOut').innerHTML = '<div style="font-size:11px;color:var(--text-2)">Olculuyor...</div>';
            try {
                const r = await api('/api/arh/gpu-bench', { method: 'POST', body: { count } });
                const gpuPct = Math.max(15, Math.min(95, Math.round((r.gpuMs / r.cpuMs) * 100)));
                $('gpuBenchOut').innerHTML = `
                    <div style="font-size:11px;color:var(--text-2)">CPU (${r.cpuMs} ms)</div>
                    <div class="bench-bar bench-cpu" style="width:100%">${r.cpuMs} ms</div>
                    <div style="font-size:11px;color:var(--text-2)">GPU (${r.gpuMs} ms)</div>
                    <div class="bench-bar bench-gpu" style="width:${gpuPct}%">${r.gpuMs} ms</div>
                    <div style="font-size:12px;font-weight:600;color:var(--green);margin-top:3px">${r.speedup}x hizlanma</div>
                `;
            } catch (e) { toast(e.message, 'err'); }
        });
    }

    function renderBareMetalInspector(body, info) {
        body.innerHTML = `
            <div class="insp-card">
                <h4>OS Bare-Metal Haritasi</h4>
                <div style="font-size:12px;color:var(--text-1)">Port: <strong>${info.ports.length}</strong> | MMIO: <strong>${info.mmios.length}</strong></div>
                ${info.ports.map(p => `<div class="outline-item"><span>port ${escapeHtml(p.name)} (${p.dir})</span><span style="color:var(--amber)">${escapeHtml(p.addr)}</span></div>`).join('')}
                ${info.mmios.map(m => `<div class="outline-item"><span>mmio ${escapeHtml(m.name)}</span><span style="color:var(--purple)">${escapeHtml(m.addr)}</span></div>`).join('')}
            </div>
        `;
    }

    // ---------------- Libraries Sidebar ----------------
    async function loadLibraries() {
        try {
            const r = await api('/api/libraries');
            state.libraries = r.libraries || [];
            $('libsPathLabel').textContent = r.libsDir;
            renderLibrariesSidebar();
        } catch (_) {}
    }

    function renderLibrariesSidebar() {
        const host = $('libsList');
        if (!state.libraries.length) {
            host.innerHTML = '<div class="empty-hint">Kurulu .arl kutuphanesi yok.</div>';
            return;
        }
        host.innerHTML = state.libraries.map(l => {
            const secCls = l.status === 'SAFE' ? 'sec-safe' : l.status === 'SCOPED' ? 'sec-scoped' : 'sec-blocked';
            const shield = l.status === 'SAFE' ? '/icons/shield-ok.ico' : l.status === 'SCOPED' ? '/icons/shield-warn.ico' : '/icons/shield-block.ico';
            const secLbl = l.status === 'SAFE' ? 'Izin yok' : l.status === 'SCOPED' ? l.declaredCaps.join(',') : 'Engelli';
            return `
                <div class="lib-card" data-path="${escapeHtml(l.path)}">
                    <div class="lib-card-top">
                        <span class="lib-name">${iconHtml(shield, 'ico-14')}${escapeHtml(l.name)}.arl</span>
                        <span class="lib-sec-tag ${secCls}">${secLbl}</span>
                    </div>
                    <div style="font-size:11px;color:var(--text-2)">v${escapeHtml(l.version)} | ${l.exports.length} fn</div>
                </div>
            `;
        }).join('');
        host.querySelectorAll('.lib-card').forEach(c => c.addEventListener('click', () => openFile(c.dataset.path)));
    }

    // ---------------- Terminal WebSocket ----------------
    function connectTerminalWs() {
        const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${proto}//${location.host}/ws/terminal`);
        state.ws = ws;
        ws.addEventListener('open', () => { if (!state.terms.length) createNewTerminal(); });
        ws.addEventListener('message', ev => {
            try {
                const msg = JSON.parse(ev.data);
                const term = state.terms.find(t => t.id === msg.id);
                if (!term) return;
                if (msg.type === 'out') appendTerm(term, msg.data, '');
                else if (msg.type === 'err') appendTerm(term, msg.data, 'term-err');
                else if (msg.type === 'done') appendTerm(term, msg.data, msg.code === 0 ? 'term-ok' : 'term-err');
                else if (msg.type === 'exit') appendTerm(term, `\n[Terminal kapandi — kod: ${msg.code}]\n`, 'term-sys');
            } catch (_) {}
        });
        ws.addEventListener('close', () => setTimeout(connectTerminalWs, 1500));
    }

    function wsSend(obj) {
        if (state.ws && state.ws.readyState === WebSocket.OPEN) state.ws.send(JSON.stringify(obj));
    }

    let termCounter = 1;
    function createNewTerminal() {
        const id = `term_${Date.now()}_${termCounter}`;
        const term = { id, name: `PowerShell ${termCounter++}`, logHtml: '' };
        state.terms.push(term);
        state.activeTermId = id;
        renderTermTabs();
        renderTermOutput();
        wsSend({ type: 'spawn', id, cwd: state.workspaceRoot });
    }

    function appendTerm(term, text, cls) {
        const safe = escapeHtml(text);
        term.logHtml += cls ? `<span class="${cls}">${safe}</span>` : safe;
        if (term.logHtml.length > 180000) term.logHtml = term.logHtml.slice(-140000);
        if (term.id === state.activeTermId) renderTermOutput();
    }

    function renderTermTabs() {
        const strip = $('termTabsStrip');
        strip.innerHTML = state.terms.map(t => `<button class="term-tab-chip ${t.id === state.activeTermId ? 'active' : ''}" data-id="${t.id}">${t.name}</button>`).join('');
        strip.querySelectorAll('.term-tab-chip').forEach(b => b.addEventListener('click', () => { state.activeTermId = b.dataset.id; renderTermTabs(); renderTermOutput(); }));
    }

    function renderTermOutput() {
        const term = state.terms.find(t => t.id === state.activeTermId);
        const out = $('termOutput');
        out.innerHTML = term ? term.logHtml : '';
        out.scrollTop = out.scrollHeight;
    }

    function sendTermInput() {
        const inp = $('termCmdInput');
        const cmd = inp.value;
        inp.value = '';
        if (!state.activeTermId) createNewTerminal();
        const term = state.terms.find(t => t.id === state.activeTermId);
        if (cmd.trim() === 'clear' || cmd.trim() === 'cls') { if (term) { term.logHtml = ''; renderTermOutput(); } return; }
        if (cmd.trim()) { state.cmdHistory.unshift(cmd); if (state.cmdHistory.length > 50) state.cmdHistory.pop(); state.cmdHistIdx = -1; }
        if (term) appendTerm(term, `${cmd}\n`, 'term-sys');
        wsSend({ type: 'input', id: state.activeTermId, data: cmd + '\n' });
    }

    $('btnTermSend').addEventListener('click', sendTermInput);
    $('termCmdInput').addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); sendTermInput(); }
        else if (e.key === 'ArrowUp' && state.cmdHistory.length) {
            state.cmdHistIdx = Math.min(state.cmdHistIdx + 1, state.cmdHistory.length - 1);
            $('termCmdInput').value = state.cmdHistory[state.cmdHistIdx];
        } else if (e.key === 'ArrowDown') {
            if (state.cmdHistIdx > 0) { state.cmdHistIdx--; $('termCmdInput').value = state.cmdHistory[state.cmdHistIdx]; }
            else { state.cmdHistIdx = -1; $('termCmdInput').value = ''; }
        }
    });
    $('btnTermNew').addEventListener('click', createNewTerminal);
    $('btnTermStop').addEventListener('click', () => { if (state.activeTermId) wsSend({ type: 'stop', id: state.activeTermId }); });
    $('btnTermClear').addEventListener('click', () => { const t = state.terms.find(x => x.id === state.activeTermId); if (t) { t.logHtml = ''; renderTermOutput(); } });
    $('btnTermHide').addEventListener('click', () => $('bottomPanel').classList.add('hidden'));

    function showBottomPanel(name) {
        $('bottomPanel').classList.remove('hidden');
        document.querySelectorAll('.ptab').forEach(b => b.classList.toggle('active', b.dataset.panel === name));
        document.querySelectorAll('.panel-body').forEach(p => p.classList.toggle('active', p.id === `panel-${name}`));
    }
    document.querySelectorAll('.ptab').forEach(b => b.addEventListener('click', () => showBottomPanel(b.dataset.panel)));

    // ---------------- Find & Replace ----------------
    function openFind() { $('findBar').classList.remove('hidden'); $('findInput').focus(); $('findInput').select(); }
    $('btnCloseFind').addEventListener('click', () => $('findBar').classList.add('hidden'));
    $('btnFindNext').addEventListener('click', () => {
        const q = $('findInput').value;
        if (!q) return;
        const text = codeInput.value;
        let idx = text.toLowerCase().indexOf(q.toLowerCase(), codeInput.selectionEnd || 0);
        if (idx === -1) idx = text.toLowerCase().indexOf(q.toLowerCase(), 0);
        if (idx !== -1) {
            codeInput.focus();
            codeInput.setSelectionRange(idx, idx + q.length);
            codeInput.scrollTop = Math.max(0, (text.slice(0, idx).split('\n').length - 5) * 21);
            syncScroll(); updateEditorRender();
        }
        $('findCount').textContent = `${text.toLowerCase().split(q.toLowerCase()).length - 1}`;
    });
    $('btnReplaceOne').addEventListener('click', () => {
        const q = $('findInput').value, r = $('replaceInput').value;
        if (!q) return;
        const sel = codeInput.value.slice(codeInput.selectionStart, codeInput.selectionEnd);
        if (sel.toLowerCase() === q.toLowerCase()) {
            const s = codeInput.selectionStart;
            codeInput.value = codeInput.value.slice(0, s) + r + codeInput.value.slice(codeInput.selectionEnd);
            codeInput.setSelectionRange(s + r.length, s + r.length);
            updateEditorRender(); renderTabs();
        }
        $('btnFindNext').click();
    });
    $('btnReplaceAll').addEventListener('click', () => {
        const q = $('findInput').value, r = $('replaceInput').value;
        if (!q) return;
        codeInput.value = codeInput.value.split(q).join(r);
        updateEditorRender(); renderTabs();
        toast('Tum eslesmeler degistirildi.', 'ok');
    });

    // ---------------- Command Palette ----------------
    const COMMANDS = [
        { label: '> Yeni Dosya', run: () => startInlineCreate('file') },
        { label: '> Yeni Klasor', run: () => startInlineCreate('folder') },
        { label: '> Klasor Ac', run: () => openFolderBrowser() },
        { label: '> Calistir (F5)', run: () => runActiveFile() },
        { label: '> Derleyici Kontrolu (Check)', run: () => checkActiveFile(true) },
        { label: '> Auto-Fix Calistir', run: () => applyAutoFix() },
        { label: '> .exe Olarak Derle', run: () => buildExeActive() },
        { label: '> Yeni Terminal', run: () => { showBottomPanel('terminal'); createNewTerminal(); } },
        { label: '> Tema: Koyu', run: () => setTheme('charcoal') },
        { label: '> Tema: Slate Mavi', run: () => setTheme('slate') },
        { label: '> Tema: Acik', run: () => setTheme('light') }
    ];

    function openPalette(prefix = '') {
        $('paletteBackdrop').classList.remove('hidden');
        $('paletteInput').value = prefix;
        $('paletteInput').focus();
        renderPalette();
    }
    function closePalette() { $('paletteBackdrop').classList.add('hidden'); }
    function renderPalette() {
        const q = $('paletteInput').value.trim().toLowerCase();
        const items = q.startsWith('>')
            ? COMMANDS.filter(c => c.label.toLowerCase().includes(q.slice(1).trim()))
            : state.flatFiles.filter(f => f.name.toLowerCase().includes(q)).slice(0, 30).map(f => ({
                label: f.name, sub: f.path.replace(state.workspaceRoot, '').replace(/^[\\/]/, ''), run: () => openFile(f.path)
            }));
        const host = $('paletteList');
        host.innerHTML = items.map((it, i) => `<div class="pal-item ${i === 0 ? 'active' : ''}" data-i="${i}"><span>${escapeHtml(it.label)}</span><span class="pal-sub">${escapeHtml(it.sub || '')}</span></div>`).join('') || '<div class="empty-hint">Sonuc yok</div>';
        host.querySelectorAll('.pal-item').forEach((el, i) => el.addEventListener('click', () => { closePalette(); items[i].run(); }));
        host._items = items;
    }
    $('paletteInput').addEventListener('input', renderPalette);
    $('paletteInput').addEventListener('keydown', e => {
        if (e.key === 'Escape') closePalette();
        if (e.key === 'Enter') { const items = $('paletteList')._items || []; if (items[0]) { closePalette(); items[0].run(); } }
    });
    $('paletteBackdrop').addEventListener('click', e => { if (e.target === $('paletteBackdrop')) closePalette(); });

    // ---------------- Search, Activity Bar, Resizers, Buttons ----------------
    $('projectSearchInput').addEventListener('keydown', async e => {
        if (e.key !== 'Enter') return;
        const query = e.target.value.trim();
        if (!query) return;
        const res = await api('/api/search', { method: 'POST', body: { query } });
        const host = $('projectSearchResults');
        if (!res.results.length) { host.innerHTML = '<div class="empty-hint">Sonuc bulunamadi.</div>'; return; }
        host.innerHTML = res.results.map(r => `<div class="search-hit" data-path="${escapeHtml(r.path)}" data-line="${r.line}"><div class="search-hit-file">${escapeHtml(r.file)}:${r.line}</div><div class="search-hit-text">${escapeHtml(r.text)}</div></div>`).join('');
        host.querySelectorAll('.search-hit').forEach(el => el.addEventListener('click', () => openFile(el.dataset.path, Number(el.dataset.line))));
    });

    document.querySelectorAll('.act-btn[data-view]').forEach(btn => {
        btn.addEventListener('click', () => {
            const v = btn.dataset.view;
            document.querySelectorAll('.act-btn[data-view]').forEach(b => b.classList.toggle('active', b === btn));
            document.querySelectorAll('.side-view').forEach(sv => sv.classList.toggle('active', sv.id === `view-${v}`));
            $('sidebar').classList.remove('hidden');
            if (v === 'libraries') loadLibraries();
            if (v === 'hardware') {
                api('/api/arh/inspect', { method: 'POST', body: { content: '' } })
                    .then(r => { $('sidebarComPorts').textContent = r.comPorts.length ? r.comPorts.join(', ') : 'Bagli COM port yok'; })
                    .catch(() => {});
            }
        });
    });

    function setTheme(name) {
        document.documentElement.setAttribute('data-theme', name);
        $('themeSelect').value = name;
        try { localStorage.setItem('aero_theme_v2', name); } catch (_) {}
    }
    $('themeSelect').addEventListener('change', e => setTheme(e.target.value));

    function makeResizer(handle, target, prop, invert = false) {
        handle.addEventListener('mousedown', e => {
            e.preventDefault();
            const startPos = prop === 'width' ? e.clientX : e.clientY;
            const startSize = target.getBoundingClientRect()[prop];
            function onMove(ev) {
                const delta = (prop === 'width' ? ev.clientX : ev.clientY) - startPos;
                target.style[prop] = Math.max(120, Math.min(580, startSize + (invert ? -delta : delta))) + 'px';
            }
            function onUp() { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); }
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
        });
    }
    makeResizer($('resizerSidebar'), $('sidebar'), 'width', false);
    makeResizer($('resizerInspector'), $('inspectorPanel'), 'width', true);
    makeResizer($('resizerTerminal'), $('bottomPanel'), 'height', true);

    $('expNewFile').addEventListener('click', () => startInlineCreate('file'));
    $('expNewFolder').addEventListener('click', () => startInlineCreate('folder'));
    $('expRefresh').addEventListener('click', refreshTree);
    $('expOpenFolder').addEventListener('click', openFolderBrowser);
    $('btnWsChange').addEventListener('click', openFolderBrowser);
    $('wOpenFolder').addEventListener('click', openFolderBrowser);
    $('wNewAr').addEventListener('click', () => startInlineCreate('file'));
    $('wNewFolder').addEventListener('click', () => startInlineCreate('folder'));
    $('wNewArl').addEventListener('click', () => promptNewFileModal(state.workspaceRoot, '.arl'));
    $('wNewArh').addEventListener('click', () => promptNewFileModal(state.workspaceRoot, '.arh'));
    $('btnRun').addEventListener('click', runActiveFile);
    $('btnCheck').addEventListener('click', () => checkActiveFile(true));
    $('btnAutoFix').addEventListener('click', applyAutoFix);
    $('btnBannerFix').addEventListener('click', applyAutoFix);
    $('btnBuildExe').addEventListener('click', buildExeActive);
    $('btnQuickOpen').addEventListener('click', () => openPalette(''));
    $('btnCmdPalette').addEventListener('click', () => openPalette('> '));
    $('btnToggleInspector').addEventListener('click', () => $('inspectorPanel').classList.toggle('hidden'));
    $('btnCloseInspector').addEventListener('click', () => $('inspectorPanel').classList.add('hidden'));
    $('btnToggleTerminal').addEventListener('click', () => $('bottomPanel').classList.toggle('hidden'));
    $('chkAutoRun').addEventListener('change', e => { state.autoRun = e.target.checked; toast(state.autoRun ? 'Oto-Run acildi.' : 'Oto-Run kapatildi.'); });
    $('btnRefreshLibs').addEventListener('click', loadLibraries);
    $('btnNewArlTemplate').addEventListener('click', () => promptNewFileModal(state.workspaceRoot, '.arl'));
    $('btnNewArhEsp32').addEventListener('click', () => promptNewFileModal(state.workspaceRoot, '.arh'));

    $('tplEsp32').addEventListener('click', () => promptNewFileModal(state.workspaceRoot, '.arh',
`target esp32("COM3")

// ESP32 Servo & Mesafe Sensoru
pin led = out(2)
pin kol = servo(9)
pin mesafe = sensor(12)

when mesafe < 25:
    led = ON
    kol.angle(120)
`));
    $('tplGpu').addEventListener('click', () => promptNewFileModal(state.workspaceRoot, '.arh',
`target gpu

// AERO GPU Paralel Hesaplama
gpu fn hizlandir(n: int) -> int:
    set acc = 0
    gpu loop (100000) as i:
        acc = acc + (i % 7)
    return acc
`));
    $('tplOs').addEventListener('click', () => promptNewFileModal(state.workspaceRoot, '.arh',
`target baremetal

// AERO-OS x86_64 Donanim Surucusu
port klavye = in(0x60)
port durum = in(0x64)
mmio vga_ekran = 0xB8000
`));

    window.addEventListener('keydown', e => {
        if (e.key === 'F5') { e.preventDefault(); runActiveFile(); }
        else if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); saveActiveFile(true); }
        else if (e.ctrlKey && e.key.toLowerCase() === 'p') { e.preventDefault(); openPalette(e.shiftKey ? '> ' : ''); }
        else if (e.ctrlKey && e.key.toLowerCase() === 'f' && !e.shiftKey) { e.preventDefault(); openFind(); }
        else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'f') { e.preventDefault(); document.querySelector('.act-btn[data-view="search"]').click(); $('projectSearchInput').focus(); }
        else if (e.ctrlKey && e.key.toLowerCase() === 'n') { e.preventDefault(); startInlineCreate('file'); }
        else if (e.ctrlKey && e.key.toLowerCase() === 'o') { e.preventDefault(); openFolderBrowser(); }
        else if (e.ctrlKey && e.key === '`') { e.preventDefault(); $('bottomPanel').classList.toggle('hidden'); }
        else if (e.altKey && e.key.toLowerCase() === 'f') { e.preventDefault(); applyAutoFix(); }
    });

    // ---------------- Drag & Drop Folder / File Anywhere in IDE ----------------
    let dragDepth = 0;
    window.addEventListener('dragenter', e => {
        if (!e.dataTransfer || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        dragDepth++;
        $('dropOverlay').classList.remove('hidden');
    });
    window.addEventListener('dragover', e => {
        if (!e.dataTransfer || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
    });
    window.addEventListener('dragleave', e => {
        if (!e.dataTransfer || !e.dataTransfer.types.includes('Files')) return;
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) $('dropOverlay').classList.add('hidden');
    });
    window.addEventListener('drop', async e => {
        if (!e.dataTransfer || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        dragDepth = 0;
        $('dropOverlay').classList.add('hidden');

        const items = e.dataTransfer.items;
        if (!items || items.length === 0) return;

        const firstItem = items[0];
        const entry = firstItem.webkitGetAsEntry ? firstItem.webkitGetAsEntry() : null;

        try {
            if (entry && entry.isDirectory) {
                setStatus(`Klasor aciliyor: ${entry.name}...`);
                const children = await new Promise(resolve => {
                    const reader = entry.createReader();
                    const names = [];
                    function readBatch() {
                        reader.readEntries(batch => {
                            if (!batch || batch.length === 0) resolve(names);
                            else {
                                for (const b of batch) names.push(b.name);
                                if (names.length >= 60) resolve(names);
                                else readBatch();
                            }
                        }, () => resolve(names));
                    }
                    readBatch();
                });
                const res = await api('/api/resolve-dropped', {
                    method: 'POST',
                    body: { name: entry.name, isDir: true, children }
                });
                state.expandedDirs.clear();
                state.selectedTreePath = null;
                await refreshTree();
                if (state.activeTermId) {
                    wsSend({ type: 'input', id: state.activeTermId, data: `Set-Location "${res.root}"\n` });
                }
                toast(`Klasor acildi: ${res.name}`, 'ok');
                setStatus(`Klasor: ${res.name}`);
            } else {
                const file = e.dataTransfer.files[0];
                if (!file) return;
                setStatus(`Dosya aciliyor: ${file.name}...`);
                const res = await api('/api/resolve-dropped', {
                    method: 'POST',
                    body: { name: file.name, isDir: false, size: file.size }
                });
                state.expandedDirs.clear();
                await refreshTree();
                if (res.filePath) await openFile(res.filePath);
                toast(`Acildi: ${file.name}`, 'ok');
            }
        } catch (err) {
            toast(err.message, 'err');
            setStatus('Hazir');
        }
    });

    function escapeHtml(s) {
        return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    async function boot() {
        try { const saved = localStorage.getItem('aero_theme_v2'); if (saved) setTheme(saved); } catch (_) {}
        const info = await api('/api/info');
        state.libraries = info.libraries || [];
        $('libsPathLabel').textContent = info.libsDir;
        await refreshTree();
        connectTerminalWs();
        const firstAr = state.flatFiles.find(f => f.name === 'benim_antivirus.ar') || state.flatFiles.find(f => f.ext === '.ar');
        if (firstAr) await openFile(firstAr.path);
    }

    boot().catch(err => toast(`Baslatma hatasi: ${err.message}`, 'err'));
})();
