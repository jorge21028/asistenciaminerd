let combosReportesCalif = [];
let mapaAsignaturasReportes = {};
let cursosReportes = [];

function paramsURL() { return new URLSearchParams(window.location.search); }

async function inicializar() {
    try {
        const [combos, asignaturas, cursos] = await Promise.all([
            apiFetch('asignaciones.php'), apiFetch('asignaturas.php'), apiFetch('cursos.php'),
        ]);
        combosReportesCalif = combos;
        cursosReportes = cursos;
        asignaturas.forEach(a => { mapaAsignaturasReportes[a.id] = a; });

        document.getElementById('cursoAsignatura').innerHTML =
            '<option value="">Selecciona…</option>' +
            combos.map(c => `<option value="${c.curso_id}:${c.asignatura_id}">${escaparHtml(c.curso_nombre)} — ${escaparHtml(c.asignatura_nombre)}</option>`).join('');

        const params = paramsURL();
        if (params.get('curso_id') && params.get('asignatura_id')) {
            document.getElementById('cursoAsignatura').value = `${params.get('curso_id')}:${params.get('asignatura_id')}`;
        }
        if (params.get('tipo')) document.getElementById('tipoReporte').value = params.get('tipo');

        await actualizarOpcionesTipo();
        await cargarSubselectores();

        if (params.get('actividad_id')) document.getElementById('selectActividad').value = params.get('actividad_id');
        if (params.get('unidad_id')) document.getElementById('selectUnidad').value = `ra:${params.get('unidad_id')}`;
        if (params.get('competencia_id')) document.getElementById('selectUnidad').value = `comp:${params.get('competencia_id')}`;
        if (params.get('periodo_id')) document.getElementById('selectPeriodo').value = params.get('periodo_id');

        mostrarCamposSegunTipo();
        if (params.get('tipo')) generarReporte();
    } catch (err) {
        mostrarAlerta('alertaReportesCalif', err.message);
    }
}

function comboActualReportes() {
    const valor = document.getElementById('cursoAsignatura').value;
    if (!valor) return null;
    const [cursoId, asignaturaId] = valor.split(':');
    return { cursoId, asignaturaId, asignatura: mapaAsignaturasReportes[asignaturaId], curso: cursosReportes.find(c => String(c.id) === cursoId) };
}

async function actualizarOpcionesTipo() {
    const combo = comboActualReportes();
    const optUnidad = document.querySelector('#tipoReporte option[value="unidad"]');
    if (combo && combo.asignatura && combo.asignatura.tipo === 'taller') {
        optUnidad.disabled = true;
        optUnidad.textContent = 'Por RA / competencia (no aplica a taller)';
        if (document.getElementById('tipoReporte').value === 'unidad') document.getElementById('tipoReporte').value = 'periodo';
    } else {
        optUnidad.disabled = false;
        optUnidad.textContent = 'Por RA / competencia';
    }
    // El reporte de módulo completo solo aplica a técnico-profesional (con RA)
    const optModulo = document.querySelector('#tipoReporte option[value="modulo"]');
    const esTecnico = !!(combo && combo.asignatura && combo.asignatura.tipo === 'tecnico');
    optModulo.disabled = !esTecnico;
    optModulo.textContent = esTecnico ? 'Módulo completo (todos los RA)' : 'Módulo completo (solo técnico-profesional)';
    if (!esTecnico && document.getElementById('tipoReporte').value === 'modulo') document.getElementById('tipoReporte').value = 'anual';
    document.getElementById('labelSelectUnidad').textContent = (combo && combo.asignatura && combo.asignatura.tipo === 'tecnico') ? 'RA' : 'Competencia';
}

function mostrarCamposSegunTipo() {
    const tipo = document.getElementById('tipoReporte').value;
    document.getElementById('campoActividad').style.display = tipo === 'actividad' ? 'flex' : 'none';
    document.getElementById('campoUnidad').style.display = tipo === 'unidad' ? 'flex' : 'none';
    document.getElementById('campoPeriodo').style.display = tipo === 'periodo' ? 'block' : 'none';
}

async function cargarSubselectores() {
    const combo = comboActualReportes();
    if (!combo) return;

    try {
        const actividades = await apiFetch(`calif_actividades.php?curso_id=${combo.cursoId}&asignatura_id=${combo.asignaturaId}`);
        document.getElementById('selectActividad').innerHTML = actividades.map(a => `<option value="${a.id}">${escaparHtml(a.nombre)}</option>`).join('') || '<option value="">— Sin actividades —</option>';

        if (combo.asignatura.tipo === 'tecnico') {
            const ras = await apiFetch(`asignatura_unidades.php?asignatura_id=${combo.asignaturaId}`);
            document.getElementById('selectUnidad').innerHTML = ras.map(r => `<option value="ra:${r.id}">${escaparHtml(r.codigo ? r.codigo + ': ' : '')}${escaparHtml(r.titulo)}</option>`).join('') || '<option value="">— Sin RA —</option>';
        } else {
            const competencias = await apiFetch(`competencias.php?asignatura_id=${combo.asignaturaId}`);
            document.getElementById('selectUnidad').innerHTML = competencias.map(c => `<option value="comp:${c.id}">${escaparHtml(c.codigo ? c.codigo + ': ' : '')}${escaparHtml(c.descripcion)}</option>`).join('') || '<option value="">— Sin competencias —</option>';
        }

        if (combo.curso) {
            const periodos = await apiFetch(`periodos.php?anio_escolar=${encodeURIComponent(combo.curso.anio_escolar)}`);
            document.getElementById('selectPeriodo').innerHTML = periodos.map(p => `<option value="${p.id}">${escaparHtml(p.nombre)}</option>`).join('') || '<option value="">— Sin períodos —</option>';
        }
    } catch (err) {
        mostrarAlerta('alertaReportesCalif', err.message);
    }
}

document.getElementById('cursoAsignatura').addEventListener('change', async () => { await actualizarOpcionesTipo(); await cargarSubselectores(); });
document.getElementById('tipoReporte').addEventListener('change', mostrarCamposSegunTipo);
document.getElementById('btnGenerar').addEventListener('click', generarReporte);
document.getElementById('btnExcel').addEventListener('click', exportarExcel);

// ---------------------------------------------------------------------
// Utilidades de presentación
// ---------------------------------------------------------------------
function filasEncabezado(enc) {
    return `
        <tr><td><strong>Centro:</strong></td><td colspan="4">${escaparHtml(enc.centro || '—')}</td></tr>
        <tr><td><strong>Profesor:</strong></td><td colspan="4">${escaparHtml(enc.profesor || '—')}</td></tr>
        <tr><td><strong>Año escolar:</strong></td><td colspan="4">${escaparHtml(enc.anio_escolar || '—')}</td></tr>
        <tr><td><strong>Curso:</strong></td><td colspan="4">${escaparHtml(enc.curso || '—')}</td></tr>
        <tr><td><strong>Asignatura:</strong></td><td colspan="4">${escaparHtml(enc.asignatura || '—')}</td></tr>
        ${enc.periodo ? `<tr><td><strong>Período:</strong></td><td colspan="4">${escaparHtml(enc.periodo)}</td></tr>` : ''}
        ${enc.unidad ? `<tr><td><strong>RA/Competencia:</strong></td><td colspan="4">${escaparHtml(enc.unidad)}</td></tr>` : ''}
        <tr><td><strong>Nota mínima:</strong></td><td colspan="4">${enc.nota_minima}%</td></tr>
        <tr><td>&nbsp;</td></tr>
    `;
}

function filaMinMax(mm) {
    if (mm.min === null) return '';
    return `<tr><td><strong>Calificación mínima del grupo:</strong></td><td>${mm.min}%</td><td><strong>Calificación máxima del grupo:</strong></td><td>${mm.max}%</td></tr><tr><td>&nbsp;</td></tr>`;
}

function claseFila(aprobado) {
    if (aprobado === false) return 'style="background:var(--color-absent-bg);"';
    if (aprobado === true) return 'style="background:var(--color-present-bg);"';
    return '';
}

function estadoTexto(aprobado) {
    if (aprobado === null || aprobado === undefined) return 'Sin calificar';
    return aprobado ? 'Aprobado' : 'Reprobado';
}

function marca(pct, minmax) {
    if (pct === null || !minmax || minmax.min === null) return '';
    if (pct === minmax.max) return ' 🔺';
    if (pct === minmax.min) return ' 🔻';
    return '';
}

// Asignaturas que trabajan con RA: cada RA se muestra como CRA, R1, R2, R3 y Total RA.
//   CRA      = lo que obtuvo en el RA (aunque no haya aprobado)
//   RP1-RP3    = lo que obtuvo en cada recuperación
//   Total RA = CRA si aprobó; si no, la recuperación con la que aprobó
const SUBCOLUMNAS_RA = ['CRA', 'RP1', 'RP2', 'RP3', 'Total RA'];

function thSubcolumnasRA() {
    return SUBCOLUMNAS_RA.map(s => `<th class="num">${s}</th>`).join('');
}

function celdasRA(d) {
    const num = v => (v === null || v === undefined) ? '—' : v;
    const negrita = clave => d && d.aprobo_en === clave ? ' style="font-weight:700;"' : '';
    if (!d) return SUBCOLUMNAS_RA.map(() => '<td class="num">—</td>').join('');
    return `<td class="num"${negrita('CRA')}>${num(d.cra)}</td>` +
        `<td class="num"${negrita('R1')}>${num(d.r[0])}</td>` +
        `<td class="num"${negrita('R2')}>${num(d.r[1])}</td>` +
        `<td class="num"${negrita('R3')}>${num(d.r[2])}</td>` +
        `<td class="num" style="font-weight:700;">${num(d.total)}</td>`;
}


// ---------------------------------------------------------------------
// Módulo completo: todos los RA con CRA / RP1 / RP2 / RP3 / Total RA
// ---------------------------------------------------------------------
function renderModulo(data) {
    const thRAs = data.ras.map(r =>
        `<th class="num" colspan="5" title="${escaparHtml((r.codigo ? r.codigo + ': ' : '') + r.titulo)}">${escaparHtml(r.codigo || r.titulo)} (${r.valor} pts)</th>`).join('');
    const thSub = data.ras.map(() => thSubcolumnasRA()).join('');

    const filas = data.estudiantes.map(e => `<tr ${claseFila(e.aprobado)}>
            <td class="num">${escaparHtml(e.matricula || '—')}</td>
            <td class="nombre-estudiante">${escaparHtml(e.nombre)}</td>
            ${data.ras.map(r => celdasRA(e.ras[r.id])).join('')}
            <td class="num" style="font-weight:700;">${e.total_modulo}</td>
            <td class="num">${e.ras_aprobados}/${data.ras.length}</td>
            <td class="num">${e.porcentaje !== null ? e.porcentaje + '%' + marca(e.porcentaje, data.minmax) : '—'}</td>
            <td class="num">${estadoTexto(e.aprobado)}</td>
        </tr>`).join('');

    document.getElementById('contenedorReporte').innerHTML = `
        <div class="card">
            <h3>Módulo completo — ${escaparHtml(data.encabezado.asignatura)} <span style="font-weight:400; color:var(--color-ink-soft);">(${data.ras.length} RA · ${data.valor_modulo} pts)</span></h3>
            <div class="tabla-wrap">
                <table id="tablaReporte">
                    <tbody>${filasEncabezado(data.encabezado)}${filaMinMax(data.minmax)}</tbody>
                    <thead>
                        <tr><th class="num" rowspan="2">Matrícula</th><th rowspan="2">Estudiante</th>${thRAs}<th class="num" rowspan="2">Total módulo</th><th class="num" rowspan="2">RA aprobados</th><th class="num" rowspan="2">%</th><th class="num" rowspan="2">Estado</th></tr>
                        <tr>${thSub}</tr>
                    </thead>
                    <tbody>${filas}</tbody>
                </table>
            </div>
        </div>
    `;
}

// ---------------------------------------------------------------------
// Generar
// ---------------------------------------------------------------------
async function generarReporte() {
    const combo = comboActualReportes();
    if (!combo) { mostrarAlerta('alertaReportesCalif', 'Selecciona un curso y asignatura.'); return; }
    const tipo = document.getElementById('tipoReporte').value;
    const cont = document.getElementById('contenedorReporte');
    cont.innerHTML = '<div class="card"><p>Generando…</p></div>';

    try {
        let params = `tipo=${tipo}`;
        if (tipo === 'actividad') {
            const actId = document.getElementById('selectActividad').value;
            if (!actId) { cont.innerHTML = '<div class="vacio-estado">No hay actividades para elegir.</div>'; return; }
            params += `&actividad_id=${actId}`;
            const data = await apiFetch(`calif_reportes.php?${params}`);
            renderActividad(data);
        } else if (tipo === 'unidad') {
            const valor = document.getElementById('selectUnidad').value;
            if (!valor) { cont.innerHTML = '<div class="vacio-estado">No hay RA/competencias para elegir.</div>'; return; }
            const [prefijo, id] = valor.split(':');
            params += `&curso_id=${combo.cursoId}&asignatura_id=${combo.asignaturaId}&${prefijo === 'ra' ? 'unidad_id' : 'competencia_id'}=${id}`;
            const data = await apiFetch(`calif_reportes.php?${params}`);
            renderUnidad(data);
        } else if (tipo === 'periodo') {
            const perId = document.getElementById('selectPeriodo').value;
            if (!perId) { cont.innerHTML = '<div class="vacio-estado">No hay períodos para elegir.</div>'; return; }
            params += `&curso_id=${combo.cursoId}&asignatura_id=${combo.asignaturaId}&periodo_id=${perId}`;
            const data = await apiFetch(`calif_reportes.php?${params}`);
            renderPeriodo(data);
        } else if (tipo === 'modulo') {
            params += `&curso_id=${combo.cursoId}&asignatura_id=${combo.asignaturaId}`;
            const data = await apiFetch(`calif_reportes.php?${params}`);
            renderModulo(data);
        } else {
            params += `&curso_id=${combo.cursoId}&asignatura_id=${combo.asignaturaId}`;
            const data = await apiFetch(`calif_reportes.php?${params}`);
            renderAnual(data);
        }
    } catch (err) {
        cont.innerHTML = '';
        mostrarAlerta('alertaReportesCalif', err.message);
    }
}

function renderActividad(data) {
    const filas = data.estudiantes.map(e => `
        <tr ${claseFila(e.aprobado)}>
            <td class="num">${escaparHtml(e.matricula || '—')}</td>
            <td class="nombre-estudiante">${escaparHtml(e.nombre)}</td>
            <td class="num">${e.obtenida ?? '—'}</td>
            <td class="num">${e.maxima}</td>
            <td class="num">${e.porcentaje !== null ? e.porcentaje + '%' + marca(e.porcentaje, data.minmax) : '—'}</td>
            <td class="num">${estadoTexto(e.aprobado)}</td>
            <td>${escaparHtml(e.observaciones || '')}</td>
        </tr>
    `).join('');

    document.getElementById('contenedorReporte').innerHTML = `
        <div class="card">
            <h3>${escaparHtml(data.actividad.nombre)} <span style="font-weight:400; color:var(--color-ink-soft);">(${data.actividad.valor_maximo} pts)</span></h3>
            <div class="tabla-wrap">
                <table id="tablaReporte">
                    <tbody>${filasEncabezado(data.encabezado)}${filaMinMax(data.minmax)}</tbody>
                    <thead><tr><th class="num">Matrícula</th><th>Estudiante</th><th class="num">Obtenida</th><th class="num">Máxima</th><th class="num">%</th><th class="num">Estado</th><th>Observaciones</th></tr></thead>
                    <tbody>${filas}</tbody>
                </table>
            </div>
        </div>
    `;
}

function renderUnidad(data) {
    const esRA = data.modo === 'ra';
    const thActs = data.actividades.map(a => `<th class="num">${escaparHtml(a.nombre)}<br>(${a.valor_maximo})</th>`).join('');
    const filas = data.estudiantes.map(e => {
        const celdas = data.actividades.map(a => {
            const c = e.actividades[a.id] || { obtenida: 0, maxima: a.valor_maximo };
            return `<td class="num">${c.obtenida}/${c.maxima}</td>`;
        }).join('');
        return `<tr ${claseFila(e.aprobado)}>
            <td class="num">${escaparHtml(e.matricula || '—')}</td>
            <td class="nombre-estudiante">${escaparHtml(e.nombre)}</td>
            ${celdas}
            ${esRA ? celdasRA(e.ra) : `<td class="num">${e.total_obtenido}</td>`}
            <td class="num">${e.total_maximo}</td>
            <td class="num">${e.porcentaje !== null ? e.porcentaje + '%' + marca(e.porcentaje, data.minmax) : '—'}</td>
            <td class="num">${estadoTexto(e.aprobado)}</td>
        </tr>`;
    }).join('');

    document.getElementById('contenedorReporte').innerHTML = `
        <div class="card">
            <h3>${escaparHtml(data.encabezado.unidad)} <span style="font-weight:400; color:var(--color-ink-soft);">(valor total: ${data.valor_total})</span></h3>
            <div class="tabla-wrap">
                <table id="tablaReporte"
       data-modo="${esRA ? 'ra' : 'competencia'}"
       data-valor-ra="${esRA ? data.valor_total : ''}">
                    <tbody>${filasEncabezado(data.encabezado)}${filaMinMax(data.minmax)}</tbody>
                    <thead><tr><th class="num">Matrícula</th><th>Estudiante</th>${thActs}${esRA ? thSubcolumnasRA() : '<th class="num">Total</th>'}<th class="num">Valor</th><th class="num">%</th><th class="num">Estado</th></tr></thead>
                    <tbody>${filas}</tbody>
                </table>
            </div>
        </div>
    `;
}

function renderPeriodo(data) {
    const esRA = data.modo === 'ra';

    // RA: cada RA se abre en CRA / R1 / R2 / R3 / Total RA (dos filas de encabezado)
    const thCols = esRA
        ? data.columnas.map(c => `<th class="num" colspan="5" title="${escaparHtml(c.nombre)}">${escaparHtml(c.codigo || c.nombre)}</th>`).join('')
        : data.columnas.map(c => `<th class="num">${escaparHtml(c.nombre)}</th>`).join('');
    const thSub = esRA ? `<tr>${data.columnas.map(() => thSubcolumnasRA()).join('')}</tr>` : '';
    const rs = esRA ? ' rowspan="2"' : '';

    const filas = data.estudiantes.map(e => {
        const celdas = esRA
            ? data.columnas.map(c => celdasRA(e.celdas[c.id])).join('')
            : data.columnas.map(c => `<td class="num">${e.celdas[c.id] ?? 0}</td>`).join('');
        return `<tr ${claseFila(e.aprobado)}>
            <td class="num">${escaparHtml(e.matricula || '—')}</td>
            <td class="nombre-estudiante">${escaparHtml(e.nombre)}</td>
            ${celdas}
            <td class="num">${e.total_obtenido ?? '—'}</td>
            <td class="num">${e.total_maximo ?? '—'}</td>
            <td class="num">${e.porcentaje !== null ? e.porcentaje + '%' + marca(e.porcentaje, data.minmax) : '—'}</td>
            <td class="num">${estadoTexto(e.aprobado)}</td>
        </tr>`;
    }).join('');

    document.getElementById('contenedorReporte').innerHTML = `
        <div class="card">
            <h3>${escaparHtml(data.encabezado.periodo)}</h3>
            <div class="tabla-wrap">
                <table id="tablaReporte">
                    <tbody>${filasEncabezado(data.encabezado)}${filaMinMax(data.minmax)}</tbody>
                    <thead>
                        <tr><th class="num"${rs}>Matrícula</th><th${rs}>Estudiante</th>${thCols}<th class="num"${rs}>${esRA ? 'Total período' : 'Total'}</th><th class="num"${rs}>Valor</th><th class="num"${rs}>%</th><th class="num"${rs}>Estado</th></tr>
                        ${thSub}
                    </thead>
                    <tbody>${filas}</tbody>
                </table>
            </div>
        </div>
    `;
}

function renderAnualRA(data) {
    // Fila 1: períodos · Fila 2: RA de cada período · Fila 3: CRA / R1 / R2 / R3 / Total RA
    const thPeriodos = data.periodos.map(p => `<th class="num" colspan="${p.ras.length * 5}">${escaparHtml(p.nombre)}</th>`).join('');
    const thRAs = data.periodos.map(p => p.ras.map(r =>
        `<th class="num" colspan="5" title="${escaparHtml((r.codigo ? r.codigo + ': ' : '') + r.titulo)}">${escaparHtml(r.codigo || r.titulo)}</th>`).join('')).join('');
    const thSub = data.periodos.map(p => p.ras.map(() => thSubcolumnasRA()).join('')).join('');

    const filas = data.estudiantes.map(e => {
        const celdas = data.periodos.map(p => p.ras.map(r => celdasRA(e.ras[r.id])).join('')).join('');
        return `<tr ${claseFila(e.aprobado)}>
            <td class="num">${escaparHtml(e.matricula || '—')}</td>
            <td class="nombre-estudiante">${escaparHtml(e.nombre)}</td>
            ${celdas}
            <td class="num" style="font-weight:700;">${e.cfm}</td>
            <td class="num">${e.porcentaje !== null ? e.porcentaje + '%' + marca(e.porcentaje, data.minmax) : '—'}</td>
            <td class="num">${estadoTexto(e.aprobado)}</td>
        </tr>`;
    }).join('');

    const aviso = data.ras_sin_periodo > 0
        ? `<p class="subtitulo" style="color:var(--color-absent); margin-top:10px;">⚠ ${data.ras_sin_periodo} RA de esta asignatura no tienen período asignado y no se incluyen en el CFM.</p>`
        : '';

    document.getElementById('contenedorReporte').innerHTML = `
        <div class="card">
            <h3>Calificación anual — ${escaparHtml(data.encabezado.anio_escolar)} <span style="font-weight:400; color:var(--color-ink-soft);">(CFM sobre ${data.cfm_maximo} pts)</span></h3>
            <div class="tabla-wrap">
                <table id="tablaReporte">
                    <tbody>${filasEncabezado(data.encabezado)}${filaMinMax(data.minmax)}</tbody>
                    <thead>
                        <tr><th class="num" rowspan="3">Matrícula</th><th rowspan="3">Estudiante</th>${thPeriodos}<th class="num" rowspan="3">CFM</th><th class="num" rowspan="3">%</th><th class="num" rowspan="3">Estado</th></tr>
                        <tr>${thRAs}</tr>
                        <tr>${thSub}</tr>
                    </thead>
                    <tbody>${filas}</tbody>
                </table>
            </div>
            ${aviso}
        </div>
    `;
}

function renderAnual(data) {
    if (data.modo === 'ra') { renderAnualRA(data); return; }

    const thPer = data.periodos.map(p => `<th class="num">${escaparHtml(p.nombre)}</th>`).join('');
    const filas = data.estudiantes.map(e => {
        const celdas = data.periodos.map(p => `<td class="num">${e.periodos[p.id] !== null ? e.periodos[p.id] + '%' : '—'}</td>`).join('');
        return `<tr ${claseFila(e.aprobado)}>
            <td class="num">${escaparHtml(e.matricula || '—')}</td>
            <td class="nombre-estudiante">${escaparHtml(e.nombre)}</td>
            ${celdas}
            <td class="num">${e.promedio !== null ? e.promedio + '%' + marca(e.promedio, data.minmax) : '—'}</td>
            <td class="num">${estadoTexto(e.aprobado)}</td>
        </tr>`;
    }).join('');

    document.getElementById('contenedorReporte').innerHTML = `
        <div class="card">
            <h3>Calificación anual — ${escaparHtml(data.encabezado.anio_escolar)}</h3>
            <div class="tabla-wrap">
                <table id="tablaReporte">
                    <tbody>${filasEncabezado(data.encabezado)}${filaMinMax(data.minmax)}</tbody>
                    <thead><tr><th class="num">Matrícula</th><th>Estudiante</th>${thPer}<th class="num">Promedio</th><th class="num">Estado</th></tr></thead>
                    <tbody>${filas}</tbody>
                </table>
            </div>
        </div>
    `;
}

// ---------------------------------------------------------------------
// Excel
// ---------------------------------------------------------------------
function exportarExcel() {
    const tabla = document.getElementById('tablaReporte');

    if (!tabla) {
        mostrarAlerta('alertaReportesCalif', 'Genera un reporte primero.');
        return;
    }

    const tipo = document.getElementById('tipoReporte').value;
    const fecha = new Date().toISOString().slice(0, 10).replace(/-/g, '_');

    // Clonamos la tabla para no modificar la que se muestra en pantalla
    const tablaClon = tabla.cloneNode(true);

    // Procesar todas las celdas
    tablaClon.querySelectorAll('td').forEach(td => {
        let valor = td.textContent.trim();

        // Si tiene formato "3/10", "8/10", "10/10", etc.,
        // conservar solamente el número antes de "/"
        const match = valor.match(/^(\d+(?:\.\d+)?)\s*\/\s*\d+(?:\.\d+)?$/);

        if (match) {
            valor = match[1];
        }

        // Las celdas sin dato ("—", p. ej. recuperaciones que no aplican) salen vacías en Excel
        if (valor === '—') valor = '';

        td.textContent = valor;
    });

    // Crear el libro de Excel
    const wb = XLSX.utils.table_to_book(tablaClon, {
        sheet: 'Calificaciones'
    });

    XLSX.writeFile(
        wb,
        `Calificaciones_${tipo}_${fecha}.xlsx`
    );
}
function exportarExcel() {
    const tabla = document.getElementById('tablaReporte');

    if (!tabla) {
        mostrarAlerta(
            'alertaReportesCalif',
            'Genera un reporte primero.'
        );
        return;
    }

    const tipo = document.getElementById('tipoReporte').value;
    const esReporteRA = tipo === 'unidad' && tabla.dataset.modo === 'ra';
    const fecha = new Date().toISOString().slice(0, 10).replace(/-/g, '_');

    // Clonar la tabla para conservar intacto el reporte en pantalla.
    const tablaClon = tabla.cloneNode(true);

    if (esReporteRA) {
        const valorRA = Number(tabla.dataset.valorRa);

        if (!Number.isFinite(valorRA) || valorRA < 0) {
            mostrarAlerta(
                'alertaReportesCalif',
                'No se pudo identificar el valor total del RA.'
            );
            return;
        }

        // El mínimo para aprobar es el 70 % del valor del RA.
        const calificacionAprobar =
            Math.round(valorRA * 0.70 * 100) / 100;

        // Localizar las filas informativas del encabezado.
        const cuerpos = tablaClon.querySelectorAll('tbody');
        const cuerpoInformativo = cuerpos[0];

        // Eliminar la fila "Nota mínima" exclusivamente en Excel.
        Array.from(cuerpoInformativo.rows).forEach(fila => {
            if (fila.textContent.includes('Nota mínima')) {
                fila.remove();
            }
        });

        // Sustituir la información de calificaciones mínima y máxima.
        let filaCalificaciones = Array.from(cuerpoInformativo.rows)
            .find(fila =>
                fila.textContent.includes('Calificación mínima del grupo')
            );

        if (!filaCalificaciones) {
            // Crear la fila si no existe porque no hay calificaciones.
            filaCalificaciones = document.createElement('tr');

            const filaVacia = Array.from(cuerpoInformativo.rows)
                .find(fila => !fila.textContent.trim());

            if (filaVacia) {
                cuerpoInformativo.insertBefore(
                    filaCalificaciones,
                    filaVacia
                );
            } else {
                cuerpoInformativo.appendChild(filaCalificaciones);
            }

            for (let i = 0; i < 4; i++) {
                filaCalificaciones.appendChild(
                    document.createElement('td')
                );
            }
        }

        filaCalificaciones.innerHTML = `
            <td><strong>Calificación del RA:</strong></td>
            <td>${valorRA} puntos</td>
            <td><strong>Calificación para aprobar:</strong></td>
            <td>${calificacionAprobar} puntos</td>
        `;

        // Eliminar las columnas "Valor" y "%" de la tabla exportada.
        const encabezado = tablaClon.querySelector('thead tr');

        if (encabezado) {
            const indicesEliminar = Array.from(encabezado.cells)
                .map((celda, indice) => ({
                    indice,
                    texto: celda.textContent.trim()
                }))
                .filter(celda =>
                    celda.texto.toLowerCase() === 'valor' ||
                    celda.texto === '%'
                )
                .map(celda => celda.indice)
                .sort((a, b) => b - a);

            const cuerpoDatos = Array.from(
                tablaClon.querySelectorAll('tbody')
            ).at(-1);

            indicesEliminar.forEach(indice => {
                encabezado.deleteCell(indice);

                if (cuerpoDatos) {
                    Array.from(cuerpoDatos.rows).forEach(fila => {
                        if (fila.cells[indice]) {
                            fila.deleteCell(indice);
                        }
                    });
                }
            });
        }
    }

    // Limpiar las celdas y conservar solamente el número de valores
    // expresados como "obtenida/máxima", por ejemplo "8/10" -> "8".
    tablaClon.querySelectorAll('td').forEach(td => {
        let valor = td.textContent.trim();

        const match = valor.match(
            /^(\d+(?:\.\d+)?)\s*\/\s*\d+(?:\.\d+)?$/
        );

        if (match) {
            valor = match[1];
        }

        if (valor === '—') {
            valor = '';
        }

        td.textContent = valor;
    });

    const wb = XLSX.utils.table_to_book(tablaClon, {
        sheet: 'Calificaciones'
    });

    XLSX.writeFile(
        wb,
        `Calificaciones_${tipo}_${fecha}.xlsx`
    );
}


inicializar();
