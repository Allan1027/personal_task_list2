(() => {
  const CACHE_KEY = 'tasks-pwa.v2';
  const THEME_KEY = 'tasks-pwa.theme';
  const COL_NAMES_KEY = 'tasks-pwa.colnames';
  const PRI = { high: 0, medium: 1, low: 2 };
  const COL_EMOJI = { todo: '📋', inprogress: '⚡', done: '✅' };
  const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const $ = id => document.getElementById(id);

  // ── State ──
  const S = {
    lists: [], tasks: [], notes: [],
    filter: 'all', view: 'list',
    openTaskId: null, openTaskSubtasks: [],
    openNoteId: null,
    calWeekStart: getMonday(new Date()),
    calSelectedDate: toDateStr(new Date()),
    colNames: loadColNames(),
  };

  function loadColNames() {
    try { return JSON.parse(localStorage.getItem(COL_NAMES_KEY)) || { todo:'To Do', inprogress:'In Progress', done:'Done' }; }
    catch { return { todo:'To Do', inprogress:'In Progress', done:'Done' }; }
  }
  function saveColNames() { localStorage.setItem(COL_NAMES_KEY, JSON.stringify(S.colNames)); }

  function getMonday(d) {
    const dt = new Date(d); dt.setHours(0,0,0,0);
    const day = dt.getDay();
    dt.setDate(dt.getDate() - (day === 0 ? 6 : day - 1));
    return dt;
  }
  function toDateStr(d) {
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  }
  function today() { const d = new Date(); d.setHours(0,0,0,0); return d; }

  // ── Theme ──
  const savedTheme = localStorage.getItem(THEME_KEY)
    || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', savedTheme);
  $('themeToggle').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem(THEME_KEY, next);
  });

  // ── Sync bar ──
  let syncTimer;
  function showSync(text, state = 'ok') {
    let bar = document.querySelector('.sync-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'sync-bar';
      bar.innerHTML = '<div class="sync-dot"></div><span></span>';
      document.body.appendChild(bar);
    }
    bar.querySelector('.sync-dot').className = 'sync-dot ' + state;
    bar.querySelector('span').textContent = text;
    bar.classList.add('visible');
    clearTimeout(syncTimer);
    if (state === 'ok') syncTimer = setTimeout(() => bar.classList.remove('visible'), 2000);
  }

  // ── Cache ──
  function readCache() { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch { return {}; } }
  function writeCache(data) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch {} }

  // ── Helpers ──
  function uid() { return crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random(); }
  function escHtml(s) { return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function dueLabel(dateStr) {
    if (!dateStr) return null;
    const t = today(), due = new Date(dateStr + 'T00:00:00');
    const diff = Math.round((due - t) / 86400000);
    if (diff < 0) return { text: Math.abs(diff) + 'd overdue', cls: 'overdue' };
    if (diff === 0) return { text: 'Today', cls: 'today' };
    if (diff === 1) return { text: 'Tomorrow', cls: '' };
    if (diff < 7) return { text: 'In ' + diff + 'd', cls: '' };
    return { text: due.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), cls: '' };
  }
  function tasksDueOn(dateStr) { return S.tasks.filter(t => t.due === dateStr); }

  // ── Filter ──
  function filteredItems() {
    const t = today();
    const tasks = S.tasks.filter(task => {
      if (S.filter === 'today') { if (!task.due) return false; return task.due === toDateStr(t); }
      if (S.filter === 'upcoming') {
        if (!task.due) return false;
        const diff = Math.round((new Date(task.due+'T00:00:00') - t) / 86400000);
        return diff >= 0 && diff <= 7;
      }
      if (S.filter !== 'all') return task.list_id === S.filter;
      return true;
    });
    const notes = (S.filter === 'today' || S.filter === 'upcoming') ? [] : S.notes.filter(note => {
      if (S.filter !== 'all') return note.list_id === S.filter;
      return true;
    });
    const allTasks = tasks.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const p = PRI[a.priority] - PRI[b.priority];
      if (p !== 0) return p;
      if (a.due && b.due) return a.due.localeCompare(b.due);
      if (a.due) return -1; if (b.due) return 1;
      return new Date(b.created_at) - new Date(a.created_at);
    });
    const allNotes = notes.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return { tasks: allTasks, notes: allNotes };
  }

  function filteredTasks() {
    const t = today();
    return S.tasks.filter(task => {
      if (S.filter === 'today') { if (!task.due) return false; return task.due === toDateStr(t); }
      if (S.filter === 'upcoming') {
        if (!task.due) return false;
        const diff = Math.round((new Date(task.due+'T00:00:00') - t) / 86400000);
        return diff >= 0 && diff <= 7;
      }
      if (S.filter !== 'all') return task.list_id === S.filter;
      return true;
    }).sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const p = PRI[a.priority] - PRI[b.priority];
      if (p !== 0) return p;
      if (a.due && b.due) return a.due.localeCompare(b.due);
      if (a.due) return -1; if (b.due) return 1;
      return new Date(b.created_at) - new Date(a.created_at);
    });
  }

  // ── Sidebar ──
  function renderSidebar() {
    const sheetNav = $('sheetListNav');
    const nav = $('listNav');
    [nav, sheetNav].forEach(el => {
      el.innerHTML = '';
      S.lists.forEach(list => {
        const btn = document.createElement('button');
        btn.className = 'list-nav-item' + (S.filter === list.id ? ' active' : '');
        const count = S.tasks.filter(t => t.list_id === list.id && !t.completed).length;
        btn.innerHTML = `<span class="list-emoji">${list.emoji}</span><span class="list-name">${escHtml(list.name)}</span><span class="list-count">${count}</span>`;
        btn.addEventListener('click', () => setFilter(list.id, list.name));
        el.appendChild(btn);
      });
    });
    document.querySelectorAll('.nav-item[data-filter]').forEach(b => b.classList.toggle('active', b.dataset.filter === S.filter));
    document.querySelectorAll('.bottom-tab[data-filter]').forEach(b => b.classList.toggle('active', b.dataset.filter === S.filter));
  }

  function setFilter(filter, title) {
    S.filter = filter;
    const titles = { all:'Inbox', today:'Today', upcoming:'Upcoming' };
    $('viewTitle').textContent = titles[filter] || title || 'Inbox';
    renderSidebar(); renderView(); closeSidebar(); closeSheet();
  }

  // ── View routing ──
  function renderView() {
    $('listView').hidden = S.view !== 'list';
    $('boardView').hidden = S.view !== 'board';
    $('calendarView').hidden = S.view !== 'calendar';
    if (S.view === 'list') renderList();
    else if (S.view === 'board') renderBoard();
    else renderCalendar();
  }

  // ── List view ──
  function renderList() {
    const { tasks, notes } = filteredItems();
    const list = $('taskList'); const empty = $('emptyState');
    list.innerHTML = '';
    const hasItems = tasks.length > 0 || notes.length > 0;
    empty.hidden = hasItems;
    tasks.forEach(task => list.appendChild(makeListCard(task)));
    notes.forEach(note => list.appendChild(makeNoteCard(note)));
  }

  function makeNoteCard(note) {
    const li = document.createElement('li');
    li.className = 'note-card';
    li.dataset.color = note.color || 'yellow';
    const title = document.createElement('div'); title.className = 'note-card-title';
    title.textContent = note.title || 'Untitled Note';
    const preview = document.createElement('div'); preview.className = 'note-card-preview';
    preview.textContent = (note.content || '').slice(0, 120);
    li.appendChild(title); li.appendChild(preview);
    li.addEventListener('click', () => openNoteDetail(note.id));
    return li;
  }

  function makeListCard(task) {
    const li = document.createElement('li');
    li.className = 'task-item' + (task.completed ? ' is-done' : '');
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.className = 'task-checkbox'; cb.checked = task.completed;
    cb.addEventListener('change', e => {
      e.stopPropagation();
      const done = !task.completed;
      store.updateTask(task.id, { completed: done, status: done ? 'done' : 'todo' });
    });
    const body = document.createElement('div'); body.className = 'task-body';
    const title = document.createElement('div'); title.className = 'task-title'; title.textContent = task.title;
    const meta = document.createElement('div'); meta.className = 'task-meta';
    const pri = document.createElement('span'); pri.className = 'tag priority-tag ' + task.priority; pri.textContent = task.priority;
    meta.appendChild(pri);
    const due = dueLabel(task.due);
    if (due) { const d = document.createElement('span'); d.className = 'tag due-tag ' + due.cls; d.textContent = due.text; meta.appendChild(d); }
    if (S.filter === 'all' && task.list_id) {
      const lst = S.lists.find(l => l.id === task.list_id);
      if (lst) { const lt = document.createElement('span'); lt.className = 'tag list-tag'; lt.textContent = lst.emoji + ' ' + lst.name; meta.appendChild(lt); }
    }
    body.appendChild(title); body.appendChild(meta);
    li.appendChild(cb); li.appendChild(body);
    li.addEventListener('click', () => openDetail(task.id));
    return li;
  }

  // ── Board view ──
  function renderBoard() {
    // Update column titles from S.colNames
    document.querySelectorAll('.col-title[data-status]').forEach(el => {
      const s = el.dataset.status;
      el.textContent = COL_EMOJI[s] + ' ' + S.colNames[s];
    });

    const tasks = filteredTasks();
    const cols = { todo: [], inprogress: [], done: [] };
    tasks.forEach(t => { const s = t.status || 'todo'; (cols[s] || cols.todo).push(t); });

    ['todo','inprogress','done'].forEach(status => {
      const colId = 'col' + status.charAt(0).toUpperCase() + status.slice(1);
      const col = $(colId);
      $('count' + status.charAt(0).toUpperCase() + status.slice(1)).textContent = cols[status].length;
      col.innerHTML = '';
      cols[status].forEach(task => col.appendChild(makeBoardCard(task)));
      attachDropZone(col, status);
    });
  }

  function makeBoardCard(task) {
    const card = document.createElement('div');
    card.className = 'board-card';
    const title = document.createElement('div'); title.className = 'board-card-title'; title.textContent = task.title;
    const meta = document.createElement('div'); meta.className = 'board-card-meta';
    const pri = document.createElement('span'); pri.className = 'tag priority-tag ' + task.priority; pri.textContent = task.priority;
    meta.appendChild(pri);
    const due = dueLabel(task.due);
    if (due) { const d = document.createElement('span'); d.className = 'tag due-tag ' + due.cls; d.textContent = due.text; meta.appendChild(d); }
    card.appendChild(title); card.appendChild(meta);
    card.addEventListener('click', () => openDetail(task.id));

    // ── Desktop drag ──
    card.draggable = true;
    card.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', task.id);
      e.dataTransfer.effectAllowed = 'move';
      setTimeout(() => card.classList.add('dragging'), 0);
    });
    card.addEventListener('dragend', () => card.classList.remove('dragging'));

    // ── Touch drag ──
    let touchDrag = null;
    card.addEventListener('touchstart', e => {
      const touch = e.touches[0];
      touchDrag = { taskId: task.id, startX: touch.clientX, startY: touch.clientY, moved: false, ghost: null };
    }, { passive: true });

    card.addEventListener('touchmove', e => {
      if (!touchDrag) return;
      const touch = e.touches[0];
      const dx = touch.clientX - touchDrag.startX, dy = touch.clientY - touchDrag.startY;
      if (!touchDrag.moved && Math.sqrt(dx*dx + dy*dy) < 8) return;
      touchDrag.moved = true;
      e.preventDefault();
      if (!touchDrag.ghost) {
        const g = document.createElement('div');
        g.className = 'drag-ghost';
        g.textContent = task.title;
        document.body.appendChild(g);
        touchDrag.ghost = g;
        card.style.opacity = '0.35';
      }
      touchDrag.ghost.style.left = (touch.clientX - 110) + 'px';
      touchDrag.ghost.style.top = (touch.clientY - 30) + 'px';
      // highlight drop target
      document.querySelectorAll('.col-cards').forEach(c => c.classList.remove('drag-over'));
      const el = document.elementFromPoint(touch.clientX, touch.clientY);
      el?.closest('.col-cards')?.classList.add('drag-over');
    }, { passive: false });

    card.addEventListener('touchend', e => {
      if (!touchDrag) return;
      if (touchDrag.ghost) { touchDrag.ghost.remove(); card.style.opacity = ''; }
      document.querySelectorAll('.col-cards').forEach(c => c.classList.remove('drag-over'));
      if (touchDrag.moved) {
        const touch = e.changedTouches[0];
        const el = document.elementFromPoint(touch.clientX, touch.clientY);
        const colEl = el?.closest('.board-col');
        if (colEl) {
          const newStatus = colEl.dataset.status;
          if (newStatus && newStatus !== (task.status || 'todo')) {
            store.updateTask(touchDrag.taskId, { status: newStatus, completed: newStatus === 'done' });
          }
        }
      }
      touchDrag = null;
    });

    return card;
  }

  function attachDropZone(colCards, status) {
    colCards.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; colCards.classList.add('drag-over'); });
    colCards.addEventListener('dragleave', e => { if (!colCards.contains(e.relatedTarget)) colCards.classList.remove('drag-over'); });
    colCards.addEventListener('drop', e => {
      e.preventDefault();
      colCards.classList.remove('drag-over');
      const taskId = e.dataTransfer.getData('text/plain');
      const task = S.tasks.find(t => t.id === taskId);
      if (task && (task.status || 'todo') !== status) {
        store.updateTask(taskId, { status, completed: status === 'done' });
      }
    });
  }

  // ── Editable column titles ──
  document.querySelectorAll('.col-title[data-status]').forEach(span => {
    span.addEventListener('click', () => {
      const status = span.dataset.status;
      const input = document.createElement('input');
      input.className = 'col-title-input';
      input.value = S.colNames[status];
      input.maxLength = 30;
      span.replaceWith(input);
      input.focus(); input.select();
      function commit() {
        S.colNames[status] = input.value.trim() || S.colNames[status];
        saveColNames();
        input.dataset.status = status;
        input.className = 'col-title';
        input.outerHTML; // flush
        const newSpan = document.createElement('span');
        newSpan.className = 'col-title'; newSpan.dataset.status = status;
        newSpan.title = 'Click to rename';
        newSpan.textContent = COL_EMOJI[status] + ' ' + S.colNames[status];
        input.replaceWith(newSpan);
        attachColTitleEdit(newSpan);
      }
      input.addEventListener('blur', commit);
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter') input.blur();
        if (e.key === 'Escape') { input.value = S.colNames[status]; input.blur(); }
      });
    });
  });
  function attachColTitleEdit(span) {
    span.addEventListener('click', () => span.dispatchEvent(new MouseEvent('click', { bubbles: false })));
    // re-attach by cloning approach:
    span.style.cursor = 'pointer';
    span.onclick = () => {
      const status = span.dataset.status;
      const input = document.createElement('input');
      input.className = 'col-title-input'; input.value = S.colNames[status]; input.maxLength = 30;
      span.replaceWith(input); input.focus(); input.select();
      function commit() {
        S.colNames[status] = input.value.trim() || S.colNames[status]; saveColNames();
        const ns = document.createElement('span'); ns.className = 'col-title'; ns.dataset.status = status;
        ns.title = 'Click to rename'; ns.textContent = COL_EMOJI[status] + ' ' + S.colNames[status];
        input.replaceWith(ns); attachColTitleEdit(ns);
      }
      input.addEventListener('blur', commit);
      input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); if (e.key === 'Escape') { input.value = S.colNames[status]; input.blur(); }});
    };
  }

  // ── Calendar view ──
  function renderCalendar() {
    const weekStart = S.calWeekStart;
    const weekEnd = new Date(weekStart); weekEnd.setDate(weekEnd.getDate() + 6);
    $('calMonthLabel').textContent = MONTHS[weekStart.getMonth()] + ' ' + weekStart.getFullYear();

    const calWeek = $('calWeek'); calWeek.innerHTML = '';
    const todayStr = toDateStr(today());
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart); d.setDate(d.getDate() + i);
      const dStr = toDateStr(d);
      const hasTasks = tasksDueOn(dStr).length > 0;
      const btn = document.createElement('button');
      btn.className = 'cal-day' + (dStr === todayStr ? ' is-today' : '') + (dStr === S.calSelectedDate ? ' is-selected' : '');
      btn.innerHTML = `<span class="cal-day-name">${DAYS[d.getDay()]}</span>
        <span class="cal-day-num">${d.getDate()}</span>
        ${hasTasks ? '<span class="cal-dot"></span>' : '<span style="height:6px"></span>'}`;
      btn.addEventListener('click', () => { S.calSelectedDate = dStr; renderCalendar(); });
      calWeek.appendChild(btn);
    }
    renderCalDayTasks();
  }

  function renderCalDayTasks() {
    const sel = S.calSelectedDate;
    const d = new Date(sel + 'T00:00:00');
    $('calDayTitle').textContent = DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate();
    const tasks = tasksDueOn(sel);
    const list = $('calTasks'); list.innerHTML = '';
    $('calEmpty').hidden = tasks.length > 0;
    tasks.forEach(task => list.appendChild(makeListCard(task)));
  }

  $('calPrev').addEventListener('click', () => {
    S.calWeekStart.setDate(S.calWeekStart.getDate() - 7); renderCalendar();
  });
  $('calNext').addEventListener('click', () => {
    S.calWeekStart.setDate(S.calWeekStart.getDate() + 7); renderCalendar();
  });

  // ── Task detail ──
  function openDetail(taskId) {
    const task = S.tasks.find(t => t.id === taskId); if (!task) return;
    S.openTaskId = taskId;
    $('detailTitle').value = task.title;
    $('detailDesc').value = task.description || '';
    $('detailStatus').value = task.status || 'todo';
    $('detailDue').value = task.due || '';
    $('detailPriority').value = task.priority || 'medium';
    const sel = $('detailList');
    sel.innerHTML = '<option value="">Inbox</option>';
    S.lists.forEach(l => { const o = document.createElement('option'); o.value = l.id; o.textContent = l.emoji + ' ' + l.name; if (l.id === task.list_id) o.selected = true; sel.appendChild(o); });
    store.loadSubtasks(taskId).then(subs => { S.openTaskSubtasks = subs; renderSubtasks(); });
    openModal('taskDetailModal');
  }

  function renderSubtasks() {
    const subs = S.openTaskSubtasks;
    const done = subs.filter(s => s.completed).length;
    $('subtaskCount').textContent = done + '/' + subs.length;
    const prog = $('subtaskProgress'); prog.hidden = subs.length === 0;
    if (subs.length > 0) $('subtaskBar').style.width = Math.round((done / subs.length) * 100) + '%';
    const list = $('subtaskList'); list.innerHTML = '';
    subs.forEach(sub => {
      const li = document.createElement('li'); li.className = 'subtask-item';
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'subtask-cb'; cb.checked = sub.completed;
      cb.addEventListener('change', async () => { await store.updateSubtask(sub.id, S.openTaskId, { completed: !sub.completed }); sub.completed = !sub.completed; renderSubtasks(); });
      const label = document.createElement('span'); label.className = 'subtask-label' + (sub.completed ? ' done' : ''); label.textContent = sub.title;
      const del = document.createElement('button'); del.className = 'subtask-del'; del.textContent = '×';
      del.addEventListener('click', async () => { await store.deleteSubtask(sub.id, S.openTaskId); S.openTaskSubtasks = S.openTaskSubtasks.filter(s => s.id !== sub.id); renderSubtasks(); });
      li.appendChild(cb); li.appendChild(label); li.appendChild(del); list.appendChild(li);
    });
  }

  function saveDetail() {
    if (!S.openTaskId) return;
    const status = $('detailStatus').value;
    store.updateTask(S.openTaskId, {
      title: $('detailTitle').value.trim() || 'Untitled',
      description: $('detailDesc').value,
      status,
      completed: status === 'done',
      due: $('detailDue').value || null,
      priority: $('detailPriority').value,
      list_id: $('detailList').value || null,
    });
  }
  ['detailTitle','detailDesc','detailStatus','detailDue','detailPriority','detailList'].forEach(id => $(id).addEventListener('change', saveDetail));
  $('detailTitle').addEventListener('blur', saveDetail);

  $('deleteTaskBtn').addEventListener('click', () => {
    const task = S.tasks.find(t => t.id === S.openTaskId); if (!task) return;
    if (!confirm('Delete "' + task.title + '"?')) return;
    store.deleteTask(S.openTaskId); closeModal('taskDetailModal');
  });

  // ── Note detail ──
  function openNoteDetail(noteId) {
    const note = S.notes.find(n => n.id === noteId); if (!note) return;
    S.openNoteId = noteId;
    $('ndTitle').value = note.title || '';
    $('ndContent').value = note.content || '';
    setNdColor(note.color || 'yellow');
    const sel = $('ndList');
    sel.innerHTML = '<option value="">Inbox</option>';
    S.lists.forEach(l => { const o = document.createElement('option'); o.value = l.id; o.textContent = l.emoji + ' ' + l.name; if (l.id === note.list_id) o.selected = true; sel.appendChild(o); });
    openModal('noteDetailModal');
  }

  function setNdColor(color) {
    $('ndColorBar').style.background = colorToCss(color);
    document.querySelectorAll('#ndColorPicker .color-swatch').forEach(sw => sw.classList.toggle('selected', sw.dataset.color === color));
  }

  function colorToCss(color) {
    const map = { yellow:'#fde047', green:'#86efac', pink:'#f9a8d4', blue:'#93c5fd', purple:'#c4b5fd', none:'transparent' };
    return map[color] || 'transparent';
  }

  function saveNoteDetail() {
    if (!S.openNoteId) return;
    const color = document.querySelector('#ndColorPicker .color-swatch.selected')?.dataset.color || 'yellow';
    store.updateNote(S.openNoteId, {
      title: $('ndTitle').value.trim(),
      content: $('ndContent').value,
      color,
      list_id: $('ndList').value || null,
    });
  }

  ['ndTitle','ndContent','ndList'].forEach(id => $(id).addEventListener('input', saveNoteDetail));
  ['ndTitle','ndContent','ndList'].forEach(id => $(id).addEventListener('change', saveNoteDetail));

  document.querySelectorAll('#ndColorPicker .color-swatch').forEach(sw => {
    sw.addEventListener('click', () => {
      setNdColor(sw.dataset.color); saveNoteDetail();
    });
  });

  document.querySelectorAll('#nnColorPicker .color-swatch').forEach(sw => {
    sw.addEventListener('click', () => {
      document.querySelectorAll('#nnColorPicker .color-swatch').forEach(s => s.classList.remove('selected'));
      sw.classList.add('selected');
    });
  });
  // default first swatch selected
  document.querySelector('#nnColorPicker .color-swatch')?.classList.add('selected');

  $('deleteNoteBtn').addEventListener('click', () => {
    const note = S.notes.find(n => n.id === S.openNoteId); if (!note) return;
    if (!confirm('Delete "' + (note.title || 'this note') + '"?')) return;
    store.deleteNote(S.openNoteId); closeModal('noteDetailModal');
  });

  // ── New note form ──
  function openNewNote() {
    populateListSelect('nnList');
    document.querySelectorAll('#nnColorPicker .color-swatch').forEach(s => s.classList.remove('selected'));
    document.querySelector('#nnColorPicker .color-swatch')?.classList.add('selected');
    $('newNoteForm').reset();
    document.querySelector('#nnColorPicker .color-swatch')?.classList.add('selected');
    openModal('newNoteModal'); setTimeout(() => $('nnContent').focus(), 50);
  }
  $('newNoteBtn').addEventListener('click', openNewNote);
  $('newNoteForm').addEventListener('submit', async e => {
    e.preventDefault();
    const color = document.querySelector('#nnColorPicker .color-swatch.selected')?.dataset.color || 'yellow';
    const note = { id: uid(), title: $('nnTitle').value.trim(),
      content: $('nnContent').value.trim(), color,
      list_id: $('nnList').value || null, created_at: new Date().toISOString() };
    await store.addNote(note); $('newNoteForm').reset(); closeModal('newNoteModal');
  });

  // ── FAB menu ──
  $('fabBtn').addEventListener('click', () => {
    const menu = $('fabMenu'); menu.hidden = !menu.hidden;
  });
  $('fabTask').addEventListener('click', () => { $('fabMenu').hidden = true; openNewTask('todo'); });
  $('fabNote').addEventListener('click', () => { $('fabMenu').hidden = true; openNewNote(); });
  document.addEventListener('click', e => {
    if (!$('fabMenu').hidden && !e.target.closest('#fabBtn') && !e.target.closest('#fabMenu')) $('fabMenu').hidden = true;
  });

  $('subtaskForm').addEventListener('submit', async e => {
    e.preventDefault();
    const title = $('subtaskInput').value.trim(); if (!title || !S.openTaskId) return;
    const sub = await store.addSubtask(S.openTaskId, title);
    S.openTaskSubtasks.push(sub); $('subtaskInput').value = ''; renderSubtasks();
  });

  // ── Modals ──
  function openModal(id) { $(id).hidden = false; }
  function closeModal(id) { $(id).hidden = true; }
  document.querySelectorAll('.modal-close[data-close]').forEach(btn => btn.addEventListener('click', () => closeModal(btn.dataset.close)));
  document.querySelectorAll('.modal').forEach(modal => modal.addEventListener('click', e => { if (e.target === modal) modal.hidden = true; }));

  // ── Sidebar (mobile) ──
  $('menuToggle').addEventListener('click', () => { $('sidebar').classList.add('open'); $('sidebarOverlay').hidden = false; });
  $('sidebarClose').addEventListener('click', closeSidebar);
  $('sidebarOverlay').addEventListener('click', closeSidebar);
  function closeSidebar() { $('sidebar').classList.remove('open'); $('sidebarOverlay').hidden = true; }

  // ── Projects sheet ──
  $('projectsTab').addEventListener('click', () => { $('projectsSheet').hidden = false; $('sheetOverlay').hidden = false; });
  $('sheetOverlay').addEventListener('click', closeSheet);
  function closeSheet() { $('projectsSheet').hidden = true; $('sheetOverlay').hidden = true; }

  // ── Filter buttons ──
  document.querySelectorAll('[data-filter]').forEach(btn => btn.addEventListener('click', () => { if (btn.dataset.filter) setFilter(btn.dataset.filter); }));

  // ── View tabs ──
  document.querySelectorAll('.view-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.view-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      S.view = btn.dataset.view;
      renderView();
    });
  });

  // ── New task ──
  function populateListSelect(selId) {
    const sel = $(selId); const cur = sel.value;
    while (sel.options.length > 1) sel.remove(1);
    S.lists.forEach(l => { const o = document.createElement('option'); o.value = l.id; o.textContent = l.emoji + ' ' + l.name; sel.appendChild(o); });
    if (cur && [...sel.options].find(o => o.value === cur)) sel.value = cur;
    if (S.filter !== 'all' && S.filter !== 'today' && S.filter !== 'upcoming') sel.value = S.filter;
  }
  function openNewTask(status) {
    populateListSelect('ntList'); if (status) $('ntStatus').value = status;
    openModal('newTaskModal'); setTimeout(() => $('ntTitle').focus(), 50);
  }
  $('newTaskBtn').addEventListener('click', () => openNewTask('todo'));
  document.querySelectorAll('.col-add-btn').forEach(btn => btn.addEventListener('click', () => openNewTask(btn.dataset.status)));
  $('newTaskForm').addEventListener('submit', async e => {
    e.preventDefault();
    const status = $('ntStatus').value;
    const task = { id: uid(), title: $('ntTitle').value.trim(), description: $('ntDesc').value,
      list_id: $('ntList').value || null, status, due: $('ntDue').value || null,
      priority: $('ntPriority').value, completed: status === 'done', created_at: new Date().toISOString() };
    await store.addTask(task); $('newTaskForm').reset(); closeModal('newTaskModal');
  });

  // ── New list ──
  let selectedEmoji = '📋';
  document.querySelectorAll('.emoji-opt').forEach(el => {
    el.addEventListener('click', () => { document.querySelectorAll('.emoji-opt').forEach(e => e.classList.remove('selected')); el.classList.add('selected'); selectedEmoji = el.dataset.emoji; });
  });
  function openNewList() { openModal('newListModal'); setTimeout(() => $('listName').focus(), 50); }
  $('addListBtn').addEventListener('click', openNewList);
  $('addListBtnSheet').addEventListener('click', openNewList);
  $('newListForm').addEventListener('submit', async e => {
    e.preventDefault();
    const list = { id: uid(), name: $('listName').value.trim(), emoji: selectedEmoji, sort_order: S.lists.length, created_at: new Date().toISOString() };
    await store.addList(list); $('listName').value = ''; closeModal('newListModal');
  });

  // ── Account ──
  $('accountTab').addEventListener('click', () => { if (confirm('Sign out?') && store?.signOut) store.signOut(); });
  $('signOutBtn').addEventListener('click', () => { if (confirm('Sign out?') && store?.signOut) store.signOut(); });

  // ── Stores ──
  let store;

  function makeLocalStore() {
    function read() { const c = readCache(); return { lists: c.lists||[], tasks: c.tasks||[], notes: c.notes||[] }; }
    function write() { writeCache({ lists: S.lists, tasks: S.tasks, notes: S.notes }); }
    return {
      async init() { const d = read(); S.lists = d.lists; S.tasks = d.tasks; S.notes = d.notes; },
      async addList(l) { S.lists.push(l); write(); renderSidebar(); },
      async deleteList(id) { S.lists = S.lists.filter(l=>l.id!==id); S.tasks.forEach(t=>{ if(t.list_id===id) t.list_id=null; }); S.notes.forEach(n=>{ if(n.list_id===id) n.list_id=null; }); write(); renderSidebar(); renderView(); },
      async addTask(t) { S.tasks.unshift(t); write(); renderView(); renderSidebar(); showSync('Saved'); },
      async updateTask(id, patch) { const t = S.tasks.find(t=>t.id===id); if(!t) return; Object.assign(t, patch); write(); renderView(); renderSidebar(); showSync('Saved'); },
      async deleteTask(id) { S.tasks = S.tasks.filter(t=>t.id!==id); write(); renderView(); renderSidebar(); showSync('Deleted'); },
      async addNote(n) { S.notes.unshift(n); write(); renderView(); showSync('Saved'); },
      async updateNote(id, patch) { const n = S.notes.find(n=>n.id===id); if(!n) return; Object.assign(n, patch); write(); renderView(); showSync('Saved'); },
      async deleteNote(id) { S.notes = S.notes.filter(n=>n.id!==id); write(); renderView(); showSync('Deleted'); },
      async loadSubtasks(tid) { return (readCache().subtasks||[]).filter(s=>s.task_id===tid); },
      async addSubtask(tid, title) {
        const sub = { id:uid(), task_id:tid, title, completed:false, sort_order:0, created_at:new Date().toISOString() };
        const c = readCache(); const subs = c.subtasks||[]; subs.push(sub); writeCache({...c, subtasks:subs}); return sub;
      },
      async updateSubtask(id, tid, patch) { const c = readCache(); const subs = c.subtasks||[]; const s = subs.find(s=>s.id===id); if(s) Object.assign(s,patch); writeCache({...c, subtasks:subs}); },
      async deleteSubtask(id) { const c = readCache(); writeCache({...c, subtasks:(c.subtasks||[]).filter(s=>s.id!==id)}); },
      signOut() {},
    };
  }

  function makeCloudStore(supa, userId) {
    let channel;
    function fromTask(r) {
      return { id:r.id, title:r.title, description:r.description, list_id:r.list_id,
        status:r.status||'todo', due:r.due, priority:r.priority, completed:r.completed,
        created_at:r.created_at, sort_order:r.sort_order||0 };
    }
    async function refresh() {
      showSync('Syncing…', 'syncing');
      const [lr, tr, nr] = await Promise.all([
        supa.from('lists').select('*').order('sort_order'),
        supa.from('tasks').select('*').order('created_at', { ascending: false }),
        supa.from('notes').select('*').order('created_at', { ascending: false }),
      ]);
      if (lr.error || tr.error) { showSync('Sync error','error'); return; }
      S.lists = lr.data; S.tasks = tr.data.map(fromTask);
      S.notes = nr.error ? [] : nr.data;
      writeCache({ lists: S.lists, tasks: S.tasks, notes: S.notes });
      showSync('Synced'); renderSidebar(); renderView();
    }
    return {
      async init() {
        const c = readCache(); S.lists = c.lists||[]; S.tasks = c.tasks||[]; S.notes = c.notes||[];
        renderSidebar(); renderView(); await refresh();
        channel = supa.channel('db-changes')
          .on('postgres_changes', { event:'*', schema:'public', table:'tasks', filter:`user_id=eq.${userId}` }, refresh)
          .on('postgres_changes', { event:'*', schema:'public', table:'lists', filter:`user_id=eq.${userId}` }, refresh)
          .on('postgres_changes', { event:'*', schema:'public', table:'notes', filter:`user_id=eq.${userId}` }, refresh)
          .subscribe();
      },
      async addList(l) {
        S.lists.push(l); renderSidebar();
        const { error } = await supa.from('lists').insert({ ...l, user_id: userId });
        if (error) { showSync('Error','error'); S.lists = S.lists.filter(x=>x.id!==l.id); renderSidebar(); } else showSync('Synced');
      },
      async deleteList(id) { S.lists = S.lists.filter(l=>l.id!==id); renderSidebar(); await supa.from('lists').delete().eq('id',id); showSync('Synced'); },
      async addTask(t) {
        S.tasks.unshift(t); renderView(); renderSidebar();
        const { error } = await supa.from('tasks').insert({ ...t, user_id: userId });
        if (error) { showSync('Error saving','error'); S.tasks = S.tasks.filter(x=>x.id!==t.id); renderView(); } else showSync('Synced');
      },
      async updateTask(id, patch) {
        const t = S.tasks.find(t=>t.id===id); if(!t) return;
        Object.assign(t, patch); renderView(); renderSidebar();
        const { error } = await supa.from('tasks').update(patch).eq('id',id);
        if (error) showSync('Sync error','error'); else showSync('Synced');
      },
      async deleteTask(id) { S.tasks = S.tasks.filter(t=>t.id!==id); renderView(); renderSidebar(); await supa.from('tasks').delete().eq('id',id); showSync('Synced'); },
      async addNote(n) {
        S.notes.unshift(n); renderView();
        const { error } = await supa.from('notes').insert({ ...n, user_id: userId });
        if (error) { showSync('Error saving','error'); S.notes = S.notes.filter(x=>x.id!==n.id); renderView(); } else showSync('Synced');
      },
      async updateNote(id, patch) {
        const n = S.notes.find(n=>n.id===id); if(!n) return;
        Object.assign(n, patch); renderView();
        const { error } = await supa.from('notes').update(patch).eq('id',id);
        if (error) showSync('Sync error','error'); else showSync('Synced');
      },
      async deleteNote(id) { S.notes = S.notes.filter(n=>n.id!==id); renderView(); await supa.from('notes').delete().eq('id',id); showSync('Synced'); },
      async loadSubtasks(tid) { const { data, error } = await supa.from('subtasks').select('*').eq('task_id',tid).order('sort_order'); return error ? [] : data; },
      async addSubtask(tid, title) {
        const sub = { id:uid(), task_id:tid, user_id:userId, title, completed:false, sort_order:0, created_at:new Date().toISOString() };
        await supa.from('subtasks').insert(sub); return sub;
      },
      async updateSubtask(id, tid, patch) { await supa.from('subtasks').update(patch).eq('id',id); },
      async deleteSubtask(id) { await supa.from('subtasks').delete().eq('id',id); },
      signOut() { if(channel) supa.removeChannel(channel); supa.auth.signOut(); },
      teardown() { if(channel) supa.removeChannel(channel); },
    };
  }

  // ── Auth ──
  $('authForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('authEmail').value.trim(), password = $('authPassword').value;
    if (password.length < 6) { showAuthMsg('Password must be at least 6 characters.', 'error'); return; }
    $('authSubmit').disabled = true;
    showAuthMsg('Please wait…', '');
    let session = null;
    let { data: si, error } = await supa.auth.signInWithPassword({ email, password });
    if (!error) { session = si?.session; }
    else if (error.message.includes('Invalid login') || error.message.includes('invalid_credentials')) {
      const { data: su, error: se } = await supa.auth.signUp({ email, password });
      error = se || null; session = su?.session || null;
    }
    $('authSubmit').disabled = false;
    if (error) { showAuthMsg(error.message, 'error'); return; }
    if (session) { await startCloud(session); }
    else { showAuthMsg('Supabase → Authentication → Providers → Email → turn OFF "Confirm email".', 'error'); }
  });
  function showAuthMsg(text, type) {
    const el = $('authMsg'); el.hidden = false;
    el.className = 'auth-msg' + (type ? ' '+type : ''); el.textContent = text;
  }

  // ── Bootstrap ──
  let supa;
  async function startCloud(session) {
    $('authModal').hidden = true; $('signOutBtn').hidden = false;
    store = makeCloudStore(supa, session.user.id);
    await store.init();
  }

  async function bootstrap() {
    const cfg = window.SUPABASE_CONFIG;
    const cloudOk = cfg?.url && cfg?.anonKey && window.supabase;
    if (!cloudOk) {
      store = makeLocalStore(); await store.init(); renderSidebar(); renderView(); return;
    }
    supa = window.supabase.createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
    });
    supa.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        store?.teardown?.(); store = makeLocalStore();
        store.init().then(() => { renderSidebar(); renderView(); });
        $('signOutBtn').hidden = true; $('authModal').hidden = false;
      }
    });
    const { data: { session } } = await supa.auth.getSession();
    if (session) { await startCloud(session); }
    else {
      store = makeLocalStore(); await store.init(); renderSidebar(); renderView();
      $('authModal').hidden = false;
    }
  }

  bootstrap();
})();
