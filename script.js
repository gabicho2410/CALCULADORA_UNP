/* ==========================================================================
   CALCULADORA UNP - LÓGICA PRINCIPAL (Vanilla JS)
   ========================================================================== */

// CLAVE PARA LOCALSTORAGE
const STORAGE_KEY = 'UNP_CALC_DATA';

// ESTADO GLOBAL
let appState = {
    config: { passGrade: 11, theme: 'light' },
    cycles: [] // Estructura: [{ id, name, courses: [{ id, name, credits, type, fields: [{ id, name, weight, sections: [ { nota } ] }] }] }]
};

// NAVEGACIÓN Y ESTADO ACTUAL
let currentView = 'home';
let navContext = { cycleId: null, courseId: null };
let navHistory = ['home'];

/* ================= PERSISTENCIA DE DATOS ================= */
const storage = {
    load: () => {
        const data = localStorage.getItem(STORAGE_KEY);
        if (data) {
            try {
                appState = JSON.parse(data);
                // Migración por si acaso
                if(!appState.config) appState.config = { passGrade: 11, theme: 'light' };
            } catch (e) { console.error('Error cargando datos', e); }
        }
    },
    save: () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
    }
};

/* ================= UTILIDADES MATEMÁTICAS ================= */
const calc = {
    // Calcula el promedio de un campo (Suma de notas / Num Secciones)
    fieldAvg: (field) => {
        if (!field.sections || field.sections.length === 0) return 0;
        let sum = 0, count = 0;
        field.sections.forEach(s => {
            if (s.nota !== null && s.nota !== '') {
                sum += parseFloat(s.nota);
                count++;
            }
        });
        return count === 0 ? 0 : sum / count;
    },
    // Calcula el promedio ponderado del curso
    courseAvg: (course) => {
        if (!course.fields || course.fields.length === 0) return 0;
        let total = 0;
        course.fields.forEach(f => {
            const avg = calc.fieldAvg(f);
            total += avg * (f.weight / 100);
        });
        return total;
    },
    // Calcula el peso total configurado en un curso
    courseTotalWeight: (course) => {
        return course.fields ? course.fields.reduce((acc, f) => acc + parseFloat(f.weight), 0) : 0;
    },
    // Calcula promedio de un ciclo (Ponderado por créditos)
    cycleAvg: (cycle) => {
        if (!cycle.courses || cycle.courses.length === 0) return 0;
        let sumProd = 0, sumCredits = 0;
        cycle.courses.forEach(c => {
            const avg = calc.courseAvg(c);
            sumProd += (avg * c.credits);
            sumCredits += parseFloat(c.credits);
        });
        return sumCredits === 0 ? 0 : sumProd / sumCredits;
    },
    // Trunca a 2 decimales para visualización
    round: (num) => Math.round(num * 100) / 100
};

/* ================= INTERFAZ Y NAVEGACIÓN (UI) ================= */
const ui = {
    init: () => {
        storage.load();
        ui.applyTheme(appState.config.theme);
        document.getElementById('input-pass-grade').value = appState.config.passGrade;

        // Si ya hay datos, saltar bienvenida
        if (appState.cycles.length > 0) {
            document.getElementById('welcome-screen').classList.remove('active');
            document.getElementById('app-layout').classList.add('active');
            ui.navigate('home');
        }

        // Eventos estáticos
        document.getElementById('btn-start').addEventListener('click', () => {
            document.getElementById('welcome-screen').classList.remove('active');
            document.getElementById('app-layout').classList.add('active');
            ui.navigate('home');
        });
        
        document.getElementById('btn-back').addEventListener('click', ui.goBack);
        document.getElementById('btn-theme').addEventListener('click', ui.toggleTheme);
        
        // Sidebar Navigation
        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const view = e.target.getAttribute('data-view');
                if (view) ui.navigate(view);
            });
        });

        // Cerrar modales al hacer click fuera
        document.getElementById('modal-overlay').addEventListener('click', ui.closeModals);
    },

    navigate: (viewId, context = {}) => {
        // Ocultar vistas
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
        document.querySelectorAll('.nav-item').forEach(v => v.classList.remove('active'));
        
        // Actualizar Sidebar
        const navBtn = document.querySelector(`.nav-item[data-view="${viewId}"]`);
        if (navBtn) navBtn.classList.add('active');

        // Contexto
        if (context.cycleId) navContext.cycleId = context.cycleId;
        if (context.courseId) navContext.courseId = context.courseId;

        // Historial
        if (navHistory[navHistory.length - 1] !== viewId) navHistory.push(viewId);

        // Mostrar vista y renderizar
        document.getElementById(`view-${viewId}`).classList.add('active');
        currentView = viewId;
        
        ui.updateBreadcrumbs();
        renders[viewId]();
    },

    goBack: () => {
        if (navHistory.length > 1) {
            navHistory.pop();
            const prev = navHistory.pop(); // Pop de nuevo para pasarlo a navigate y que lo vuelva a agregar
            ui.navigate(prev);
        }
    },

    updateBreadcrumbs: () => {
        const bc = document.getElementById('breadcrumbs');
        let html = `<span class="crumb" onclick="ui.navigate('home')">Inicio</span>`;
        if (currentView === 'cycle' || currentView === 'course') {
            const cycle = appState.cycles.find(c => c.id == navContext.cycleId);
            if (cycle) html += `<span class="crumb" onclick="ui.navigate('cycle')">${cycle.name}</span>`;
        }
        if (currentView === 'course') {
            const cycle = appState.cycles.find(c => c.id == navContext.cycleId);
            const course = cycle ? cycle.courses.find(c => c.id == navContext.courseId) : null;
            if (course) html += `<span class="crumb">${course.name}</span>`;
        }
        if (['stats', 'config', 'about'].includes(currentView)) {
            html += `<span class="crumb text-capitalize">${currentView}</span>`;
        }
        bc.innerHTML = html;
    },

    openModal: (modalId, data = null) => {
        document.getElementById('modal-overlay').classList.add('active');
        const modal = document.getElementById(modalId);
        modal.classList.add('active');
        
        // Rellenar datos si es edición
        if (modalId === 'modal-cycle') {
            document.getElementById('cycle-id').value = data ? data.id : '';
            document.getElementById('cycle-name').value = data ? data.name : '';
            document.getElementById('modal-cycle-title').innerText = data ? 'Editar Ciclo' : 'Crear Ciclo';
        } else if (modalId === 'modal-course') {
            document.getElementById('course-id').value = data ? data.id : '';
            document.getElementById('course-name').value = data ? data.name : '';
            document.getElementById('course-credits').value = data ? data.credits : '';
            document.getElementById('course-type').value = data ? data.type : 'Obligatorio';
            document.getElementById('modal-course-title').innerText = data ? 'Editar Curso' : 'Crear Curso';
        } else if (modalId === 'modal-field') {
            document.getElementById('field-id').value = data ? data.id : '';
            document.getElementById('field-name').value = data ? data.name : '';
            document.getElementById('field-weight').value = data ? data.weight : '';
            document.getElementById('field-sections').value = data ? data.sections.length : '';
            document.getElementById('modal-field-title').innerText = data ? 'Editar Campo' : 'Agregar Campo';
            
            // Validar peso disponible
            const cycle = appState.cycles.find(c => c.id == navContext.cycleId);
            const course = cycle.courses.find(c => c.id == navContext.courseId);
            const currentTotal = calc.courseTotalWeight(course);
            const selfWeight = data ? data.weight : 0;
            document.getElementById('field-available-weight').innerText = 100 - currentTotal + selfWeight;
        }
    },

    closeModals: () => {
        document.querySelectorAll('.modal').forEach(m => m.classList.remove('active'));
        document.getElementById('modal-overlay').classList.remove('active');
    },

    toggleTheme: () => {
        const isDark = document.body.classList.contains('dark-mode');
        appState.config.theme = isDark ? 'light' : 'dark';
        ui.applyTheme(appState.config.theme);
        storage.save();
    },

    applyTheme: (theme) => {
        if (theme === 'dark') document.body.classList.add('dark-mode');
        else document.body.classList.remove('dark-mode');
    },

    getStateColor: (avg) => {
        const pass = appState.config.passGrade;
        if (avg >= pass) return 'bg-success';
        if (avg > 0 && avg < pass) return 'bg-danger';
        return 'bg-warning';
    },

    getStateText: (avg, progress) => {
        if (progress < 100) return 'En progreso';
        return avg >= appState.config.passGrade ? 'Aprobado' : 'Desaprobado';
    }
};

/* ================= RENDERIZADO DE VISTAS ================= */
const renders = {
    home: () => {
        const container = document.getElementById('cycles-container');
        container.innerHTML = '';
        if(appState.cycles.length === 0){
            container.innerHTML = `<p class="text-muted">No tienes ciclos creados. ¡Crea uno para empezar!</p>`;
            return;
        }

        appState.cycles.forEach(cycle => {
            const prom = calc.round(calc.cycleAvg(cycle));
            const creds = cycle.courses ? cycle.courses.reduce((a, b) => a + Number(b.credits), 0) : 0;
            
            container.innerHTML += `
                <div class="card slide-up">
                    <div class="card-title">${cycle.name}</div>
                    <div class="card-stats">
                        <p>Cursos: ${cycle.courses ? cycle.courses.length : 0}</p>
                        <p>Créditos: ${creds}</p>
                        <p><strong>Promedio: ${prom}</strong></p>
                    </div>
                    <div class="card-actions">
                        <button class="btn btn-primary btn-small" onclick="ui.navigate('cycle', {cycleId: ${cycle.id}})">Entrar</button>
                        <button class="btn btn-secondary btn-small" onclick="app.editCycle(${cycle.id})">Editar</button>
                        <button class="btn btn-danger btn-small" onclick="app.deleteCycle(${cycle.id})">🗑️</button>
                    </div>
                </div>
            `;
        });
    },

    cycle: () => {
        const cycle = appState.cycles.find(c => c.id == navContext.cycleId);
        if (!cycle) return ui.navigate('home');
        
        document.getElementById('current-cycle-title').innerText = `Ciclo: ${cycle.name}`;
        
        // Resumen
        const prom = calc.cycleAvg(cycle);
        let credAprob = 0, credDesap = 0, credTotal = 0;
        
        (cycle.courses || []).forEach(c => {
            credTotal += Number(c.credits);
            const cAvg = calc.courseAvg(c);
            const cWeight = calc.courseTotalWeight(c);
            if(cWeight === 100) {
                if(cAvg >= appState.config.passGrade) credAprob += Number(c.credits);
                else credDesap += Number(c.credits);
            }
        });

        document.getElementById('cycle-summary').innerHTML = `
            <div>
                <h3 style="font-size: 2rem;">${calc.round(prom)}</h3>
                <p>Promedio Ponderado</p>
            </div>
            <div>
                <p><strong>Créditos Totales:</strong> ${credTotal}</p>
                <p><strong>Aprobados:</strong> ${credAprob} <span style="color:var(--success)">●</span></p>
                <p><strong>Desaprobados:</strong> ${credDesap} <span style="color:var(--danger)">●</span></p>
            </div>
        `;

        // Cursos
        const container = document.getElementById('courses-container');
        container.innerHTML = '';
        if(!cycle.courses || cycle.courses.length === 0) {
            container.innerHTML = `<p class="text-muted">Aún no hay cursos en este ciclo.</p>`;
            return;
        }

        cycle.courses.forEach(c => {
            const cAvg = calc.round(calc.courseAvg(c));
            const progress = calc.courseTotalWeight(c);
            const stateClass = ui.getStateColor(cAvg);
            const stateText = ui.getStateText(cAvg, progress);

            container.innerHTML += `
                <div class="card slide-up">
                    <div class="card-title">${c.name} <span class="badge ${c.type === 'Obligatorio' ? 'bg-info' : 'bg-warning'}">${c.type}</span></div>
                    <div class="card-stats">
                        <p>Créditos: ${c.credits}</p>
                        <p>Promedio: <strong>${cAvg}</strong></p>
                        <p>Estado: <span class="badge ${stateClass}">${stateText}</span></p>
                    </div>
                    <div class="card-actions">
                        <button class="btn btn-primary btn-small" onclick="ui.navigate('course', {courseId: ${c.id}})">Entrar</button>
                        <button class="btn btn-secondary btn-small" onclick="app.editCourse(${c.id})">Editar</button>
                        <button class="btn btn-danger btn-small" onclick="app.deleteCourse(${c.id})">🗑️</button>
                    </div>
                </div>
            `;
        });
    },

    course: () => {
        const cycle = appState.cycles.find(c => c.id == navContext.cycleId);
        const course = cycle.courses.find(c => c.id == navContext.courseId);
        if (!course) return ui.navigate('cycle');

        document.getElementById('current-course-title').innerText = course.name;

        // Cálculos
        const progress = calc.courseTotalWeight(course);
        const currentAvg = calc.courseAvg(course);
        const passTarget = parseFloat(appState.config.passGrade);
        
        // Lógica: Nota Necesaria
        let needText = '';
        if (progress === 100) {
            needText = currentAvg >= passTarget ? '¡Felicidades, has aprobado!' : 'Lamentablemente no has aprobado.';
        } else {
            const missingPercent = 100 - progress;
            const pointsNeeded = passTarget - currentAvg;
            
            if (pointsNeeded <= 0) {
                needText = '¡Ya tienes los puntos para aprobar!';
            } else {
                // Cuánto necesita sacar de promedio en el % restante
                const reqAvg = pointsNeeded / (missingPercent / 100);
                if (reqAvg > 20) {
                    needText = `Matemáticamente imposible. Necesitas ${calc.round(reqAvg)} en el resto.`;
                } else {
                    needText = `Necesitas promediar <strong>${calc.round(reqAvg)}</strong> en el ${missingPercent}% restante para aprobar con ${passTarget}.`;
                }
            }
        }

        // Render Summary
        document.getElementById('course-summary').innerHTML = `
            <div>
                <h3 style="font-size: 2rem;">${calc.round(currentAvg)}</h3>
                <p>Promedio Actual</p>
            </div>
            <div style="text-align:right;">
                <p class="badge ${ui.getStateColor(currentAvg)}">${ui.getStateText(currentAvg, progress)}</p>
                <p style="margin-top: 5px; font-size: 0.9rem;">${needText}</p>
            </div>
        `;

        // Render Progress
        document.getElementById('weight-progress').style.width = `${progress}%`;
        const pText = document.getElementById('weight-text');
        if (progress === 100) pText.innerText = `100% Configurado. Cálculo completo.`;
        else pText.innerText = `${progress}% configurado. Faltan ${100 - progress}%.`;

        // Render Fields
        const container = document.getElementById('fields-container');
        container.innerHTML = '';
        (course.fields || []).forEach(f => {
            const fAvg = calc.round(calc.fieldAvg(f));
            const contrib = calc.round(fAvg * (f.weight / 100));

            let sectionsHtml = '';
            f.sections.forEach((s, idx) => {
                sectionsHtml += `
                    <div class="section-item">
                        <label class="text-small">N${idx+1}</label>
                        <input type="number" min="0" max="20" step="0.1" value="${s.nota !== null ? s.nota : ''}" 
                               onchange="app.updateGrade(${f.id}, ${idx}, this.value)">
                    </div>
                `;
            });

            container.innerHTML += `
                <div class="field-card slide-up">
                    <div class="field-header">
                        <div>
                            <h4>${f.name} <span class="badge bg-info">${f.weight}%</span></h4>
                            <p class="text-small text-muted">Prom: ${fAvg} | Aporta: ${contrib} al curso</p>
                        </div>
                        <div>
                            <button class="icon-btn text-muted" onclick="app.editField(${f.id})" title="Editar">✏️</button>
                            <button class="icon-btn text-muted" onclick="app.deleteField(${f.id})" title="Eliminar">🗑️</button>
                        </div>
                    </div>
                    <div class="sections-grid">
                        ${sectionsHtml}
                    </div>
                </div>
            `;
        });
    },

    stats: () => {
        let totalCourses = 0, totalCredits = 0, sumAll = 0;
        let bestCourse = { name: '-', avg: -1 };
        let worstCourse = { name: '-', avg: 21 };
        let stateCount = { approved: 0, failed: 0, progress: 0 };
        let cycleAvgs = [];

        appState.cycles.forEach(c => {
            const cAvg = calc.cycleAvg(c);
            cycleAvgs.push({ name: c.name, avg: calc.round(cAvg) });

            (c.courses || []).forEach(course => {
                totalCourses++;
                const crsAvg = calc.courseAvg(course);
                const progress = calc.courseTotalWeight(course);
                
                // General
                sumAll += crsAvg * course.credits;
                totalCredits += Number(course.credits);

                // Best/Worst
                if (crsAvg > bestCourse.avg) bestCourse = { name: course.name, avg: crsAvg };
                if (crsAvg < worstCourse.avg && progress === 100) worstCourse = { name: course.name, avg: crsAvg }; // Solo evaluar peores terminados

                // States
                if (progress < 100) stateCount.progress++;
                else if (crsAvg >= appState.config.passGrade) stateCount.approved++;
                else stateCount.failed++;
            });
        });

        const promGen = totalCredits === 0 ? 0 : calc.round(sumAll / totalCredits);

        document.getElementById('stat-prom-gen').innerText = totalCourses > 0 ? promGen : '-';
        document.getElementById('stat-mejor').innerText = totalCourses > 0 ? `${bestCourse.name} (${calc.round(bestCourse.avg)})` : '-';
        document.getElementById('stat-peor').innerText = worstCourse.avg < 21 ? `${worstCourse.name} (${calc.round(worstCourse.avg)})` : '-';
        document.getElementById('stat-cantidades').innerText = `${appState.cycles.length} Ciclos / ${totalCourses} Cursos`;

        // Render Charts (Canvas Puro)
        drawPieChart('pieChart', [
            { label: 'Aprobados', value: stateCount.approved, color: '#28a745' },
            { label: 'Desaprobados', value: stateCount.failed, color: '#dc3545' },
            { label: 'En Progreso', value: stateCount.progress, color: '#ffc107' }
        ]);

        drawBarChart('barChart', cycleAvgs);
    },
    
    config: () => {},
    about: () => {}
};

/* ================= GRÁFICOS (CANVAS PURO) ================= */
function drawPieChart(canvasId, data) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    let total = data.reduce((sum, d) => sum + d.value, 0);
    if (total === 0) {
        ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text-muted');
        ctx.font = "14px Inter";
        ctx.textAlign = "center";
        ctx.fillText("Sin datos suficientes", canvas.width/2, canvas.height/2);
        return;
    }

    let startAngle = 0;
    const cx = canvas.width / 2, cy = canvas.height / 2, r = Math.min(cx, cy) - 20;

    data.forEach(d => {
        const sliceAngle = (d.value / total) * 2 * Math.PI;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, startAngle, startAngle + sliceAngle);
        ctx.fillStyle = d.color;
        ctx.fill();
        startAngle += sliceAngle;
    });
}

function drawBarChart(canvasId, data) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (data.length === 0) {
        ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text-muted');
        ctx.font = "14px Inter";
        ctx.textAlign = "center";
        ctx.fillText("Agrega ciclos para ver gráfica", canvas.width/2, canvas.height/2);
        return;
    }

    const padding = 30, w = canvas.width - padding*2, h = canvas.height - padding*2;
    const barW = w / data.length;
    
    // Ejes
    ctx.beginPath();
    ctx.moveTo(padding, padding);
    ctx.lineTo(padding, h + padding);
    ctx.lineTo(w + padding, h + padding);
    ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--border-color');
    ctx.stroke();

    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--unp-blue');
    const isDark = document.body.classList.contains('dark-mode');
    if(isDark) ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--unp-yellow');

    data.forEach((d, i) => {
        // Max prom = 20
        const barH = (d.avg / 20) * h;
        const x = padding + (i * barW) + (barW * 0.2);
        const y = h + padding - barH;
        
        ctx.fillRect(x, y, barW * 0.6, barH);
        
        // Text
        ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text-main');
        ctx.font = "10px Inter";
        ctx.textAlign = "center";
        ctx.fillText(d.name.substring(0, 5), x + (barW*0.3), h + padding + 15);
        ctx.fillText(d.avg, x + (barW*0.3), y - 5);
        ctx.fillStyle = isDark ? '#ffcc00' : '#003366';
    });
}

/* ================= ACCIONES APP (CRUD) ================= */
const app = {
    // Generador de ID
    genId: () => Date.now(),

    // CICLOS
    saveCycle: () => {
        const id = document.getElementById('cycle-id').value;
        const name = document.getElementById('cycle-name').value;
        if (!name) return alert('Ingresa un nombre');
        
        if (id) {
            const cycle = appState.cycles.find(c => c.id == id);
            if (cycle) cycle.name = name;
        } else {
            appState.cycles.push({ id: app.genId(), name, courses: [] });
        }
        
        storage.save();
        ui.closeModals();
        renders.home();
    },
    editCycle: (id) => {
        const cycle = appState.cycles.find(c => c.id == id);
        ui.openModal('modal-cycle', cycle);
    },
    deleteCycle: (id) => {
        if (confirm('¿Seguro que deseas eliminar este ciclo y todos sus cursos?')) {
            appState.cycles = appState.cycles.filter(c => c.id != id);
            storage.save();
            renders.home();
        }
    },

    // CURSOS
    saveCourse: () => {
        const id = document.getElementById('course-id').value;
        const name = document.getElementById('course-name').value;
        const credits = document.getElementById('course-credits').value;
        const type = document.getElementById('course-type').value;
        
        if (!name || !credits) return alert('Completa los campos obligatorios');
        
        const cycle = appState.cycles.find(c => c.id == navContext.cycleId);
        
        if (id) {
            const course = cycle.courses.find(c => c.id == id);
            course.name = name; course.credits = credits; course.type = type;
        } else {
            cycle.courses.push({ id: app.genId(), name, credits, type, fields: [] });
        }
        
        storage.save();
        ui.closeModals();
        renders.cycle();
    },
    editCourse: (id) => {
        const cycle = appState.cycles.find(c => c.id == navContext.cycleId);
        const course = cycle.courses.find(c => c.id == id);
        ui.openModal('modal-course', course);
    },
    deleteCourse: (id) => {
        if (confirm('¿Seguro que deseas eliminar este curso?')) {
            const cycle = appState.cycles.find(c => c.id == navContext.cycleId);
            cycle.courses = cycle.courses.filter(c => c.id != id);
            storage.save();
            renders.cycle();
        }
    },

    // CAMPOS DE EVALUACIÓN
    saveField: () => {
        const id = document.getElementById('field-id').value;
        const name = document.getElementById('field-name').value;
        const weight = parseFloat(document.getElementById('field-weight').value);
        const numSections = parseInt(document.getElementById('field-sections').value);
        
        if (!name || !weight || !numSections) return alert('Completa todos los campos');
        
        const cycle = appState.cycles.find(c => c.id == navContext.cycleId);
        const course = cycle.courses.find(c => c.id == navContext.courseId);
        
        // Validar porcentaje total no exceda 100
        const currentTotal = calc.courseTotalWeight(course);
        const oldWeight = id ? course.fields.find(f => f.id == id).weight : 0;
        
        if ((currentTotal - oldWeight + weight) > 100) {
            return alert('La suma de porcentajes no puede superar el 100%');
        }

        if (id) {
            const field = course.fields.find(f => f.id == id);
            field.name = name; field.weight = weight;
            // Ajustar secciones si cambia el número
            if(numSections > field.sections.length) {
                for(let i=field.sections.length; i<numSections; i++) field.sections.push({ nota: null });
            } else if (numSections < field.sections.length) {
                field.sections = field.sections.slice(0, numSections);
            }
        } else {
            let sections = [];
            for(let i=0; i<numSections; i++) sections.push({ nota: null });
            course.fields.push({ id: app.genId(), name, weight, sections });
        }
        
        storage.save();
        ui.closeModals();
        renders.course();
    },
    editField: (id) => {
        const cycle = appState.cycles.find(c => c.id == navContext.cycleId);
        const course = cycle.courses.find(c => c.id == navContext.courseId);
        const field = course.fields.find(f => f.id == id);
        ui.openModal('modal-field', field);
    },
    deleteField: (id) => {
        if (confirm('¿Seguro que deseas eliminar este campo? Perderás las notas ingresadas.')) {
            const cycle = appState.cycles.find(c => c.id == navContext.cycleId);
            const course = cycle.courses.find(c => c.id == navContext.courseId);
            course.fields = course.fields.filter(f => f.id != id);
            storage.save();
            renders.course();
        }
    },

    // NOTAS
    updateGrade: (fieldId, sectionIdx, value) => {
        let nota = parseFloat(value);
        if (isNaN(nota)) nota = null;
        else if (nota < 0) nota = 0;
        else if (nota > 20) nota = 20;

        const cycle = appState.cycles.find(c => c.id == navContext.cycleId);
        const course = cycle.courses.find(c => c.id == navContext.courseId);
        const field = course.fields.find(f => f.id == fieldId);
        
        field.sections[sectionIdx].nota = nota;
        storage.save();
        renders.course(); // Re-renderizar para actualizar promedios
    },

    // CONFIGURACIÓN Y EXPORTACIÓN
    saveConfig: () => {
        const pGrade = document.getElementById('input-pass-grade').value;
        appState.config.passGrade = parseFloat(pGrade) || 11;
        storage.save();
        alert('Configuración guardada.');
    },
    
    exportData: () => {
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(appState));
        const dlAnchorElem = document.createElement('a');
        dlAnchorElem.setAttribute("href", dataStr);
        dlAnchorElem.setAttribute("download", "respaldo_calculadora_unp.json");
        dlAnchorElem.click();
    },
    
    importData: (event) => {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const imported = JSON.parse(e.target.result);
                if(imported.cycles && imported.config) {
                    appState = imported;
                    storage.save();
                    alert('Datos restaurados correctamente.');
                    window.location.reload();
                } else {
                    alert('Formato de archivo incorrecto.');
                }
            } catch (err) {
                alert('Error al leer el archivo.');
            }
        };
        reader.readAsText(file);
    },

    factoryReset: () => {
        if (confirm('¿ESTÁS ABSOLUTAMENTE SEGURO? Se borrarán todos los ciclos, cursos y notas. Esta acción no se puede deshacer.')) {
            if (confirm('Última confirmación. ¿Deseas borrar todo?')) {
                localStorage.removeItem(STORAGE_KEY);
                window.location.reload();
            }
        }
    }
};

// Iniciar aplicación
document.addEventListener('DOMContentLoaded', ui.init);