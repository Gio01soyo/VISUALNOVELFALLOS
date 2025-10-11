/**
 * @class MotorNovelaVisual
 * Gestiona la lógica principal del juego, personajes múltiples y audio.
 */
class MotorNovelaVisual {
    constructor(selectoresDOM) {
        this.guion = [];
        this.escenaActual = null;
        this.elementosDOM = this.obtenerElementosDOM(selectoresDOM);
        this.elementosPersonajes = {
            izquierda: this.elementosDOM.contenedorPersonajes.querySelector('#personaje-izquierda'),
            centro: this.elementosDOM.contenedorPersonajes.querySelector('#personaje-centro'),
            derecha: this.elementosDOM.contenedorPersonajes.querySelector('#personaje-derecha'),
        };
        this.velocidadTexto = 50;
        this.animacionTextoEnCurso = false;
        this.intervaloTexto = null;
        this.superposicion = document.querySelector('#superposicion-transicion');
        this.manejarAvanceDialogo = this.manejarAvanceDialogo.bind(this);
        this.modoMenu = null;
        this.ranurasGuardado = 5;
        this.prefijoLocalStorage = 'vn_save_slot_';
        this.archivoGuionActual = null;
        this.fondoActual = '';
        this.bgmActual = null;
        this.variables = {};
        this.historialDialogo = [];
        this.listaMaestraCGs = [
            "assets/cg/neutral_ending.png",
            "assets/cg/bad_ending2.png",
            "assets/cg/Monika_Africa.jpg"
        ];
        this.cgsDesbloqueados = JSON.parse(localStorage.getItem('cgs_desbloqueados_vn')) || [];
        this.canalesBGM = [this.elementosDOM.audioBgm1, this.elementosDOM.audioBgm2];
        this.canalBgmActivo = 0;
        this.ambienteActual = null;
        this.spriteHablandoAutomatico = true; // La función estará activada por defecto
    }


     // --- NUEVO: Método de Inicialización Principal ---
   inicializar() {
        this.inicializarAvisoFullscreen();
        this.inicializarOpciones();
        this.inicializarMenuPrincipal();
        // Conectamos los controles que están DENTRO del juego
        this.elementosDOM.botonGuardar.addEventListener('click', () => this.abrirMenu('guardar'));
        this.elementosDOM.botonCargar.addEventListener('click', () => this.abrirMenu('cargar'));
        this.elementosDOM.botonCerrarMenu.addEventListener('click', () => this.cerrarMenu());
        this.elementosDOM.botonHistorial.addEventListener('click', () => this.abrirHistorial());
        this.elementosDOM.botonCerrarHistorial.addEventListener('click', () => this.cerrarHistorial());
        this.elementosDOM.botonCerrarGaleria.addEventListener('click', () => this.cerrarGaleria());
        this.elementosDOM.botonVolverMenu.addEventListener('click', () => this.volverAlMenuPrincipal());
    }
    
    // --- FUNCIÓN MODIFICADA PARA AÑADIR PRECARGA ---
    inicializarMenuPrincipal() {
        const menu = this.elementosDOM.menuPrincipal;
        if (!menu) return;

        menu.addEventListener('click', async (event) => {
            const boton = event.target.closest('button');
            if (!boton) return;
            const accion = boton.dataset.accion;
            if (!accion) return;

            switch (accion) {
                case 'nueva-partida':
                    this.archivoGuionActual = 'scenes/capitulo1.json';
                    
                    // Mostramos la pantalla de precarga
                    this.elementosDOM.pantallaPrecarga.classList.remove('oculta');

                    try {
                        // Precargamos los recursos
                        await this.precargarRecursos(this.archivoGuionActual);

                        // Ocultamos la pantalla de precarga
                        this.elementosDOM.pantallaPrecarga.classList.add('oculta');

                        // Ahora iniciamos el juego con los recursos ya cargados
                        this.reiniciarVariables();
                        this.reproducirSFX('assets/sfx/inicio_partida.mp3');
                        
                        this.superposicion.classList.add('activa');
                        await new Promise(resolve => setTimeout(resolve, 600));
                        
                        menu.classList.add('oculto');
                        this.elementosDOM.juegoContainer.classList.remove('oculto');
                        this.elementosDOM.controlesJuego.classList.remove('oculto');

                        const primeraEscena = this.guion[0];

                        this.escenaActual = primeraEscena;
                        this.gestionarAudio();

                        this.elementosDOM.cgImagen.src = primeraEscena.imagen;
                        this.elementosDOM.pantallaCG.classList.remove('oculta');
                        this.elementosDOM.juegoContainer.classList.add('cg-activo');

                        this.superposicion.classList.remove('activa');

                        await new Promise(resolve => {
                            const cerrarHandler = async () => {
                                this.elementosDOM.pantallaCG.removeEventListener('click', cerrarHandler);
                                this.superposicion.classList.add('activa');
                                await new Promise(r => setTimeout(r, 500));
                                resolve();
                            };
                            this.elementosDOM.pantallaCG.addEventListener('click', cerrarHandler);
                        });

                        this.elementosDOM.pantallaCG.classList.add('oculta');
                        this.elementosDOM.juegoContainer.classList.remove('cg-activo');
                        
                        await this.avanzarEscena(primeraEscena.siguiente);
                        this.superposicion.classList.remove('activa');

                    } catch (error) {
                        console.error("No se pudo iniciar el juego:", error);
                        this.elementosDOM.pantallaPrecarga.classList.add('oculta');
                        this.superposicion.classList.remove('activa');
                    }
                    break;
                    
                case 'cargar-partida':
                    this.abrirMenu('cargar');
                    break;
                case 'opciones':
                    this.abrirMenuOpciones();
                    break;
                case 'galeria':
                    this.abrirGaleria();
                    break;
                case 'salir':
                    alert('Gracias por jugar. Puedes cerrar esta pestaña.');
                    break;
            }
        });
    }

    // --- NUEVA FUNCIÓN DE PRECARGA ---
    async precargarRecursos(urlGuion) {
        const respuesta = await fetch(urlGuion);
        if (!respuesta.ok) throw new Error(`Error al cargar el guion para precarga: ${respuesta.statusText}`);
        this.guion = await respuesta.json();

        const recursos = new Set(); // Usamos un Set para evitar duplicados

        // Recolectar todas las rutas de imágenes y audios del guion
        this.guion.forEach(escena => {
            if (escena.imagen) recursos.add(escena.imagen);
            if (escena.imagenFondo) recursos.add(escena.imagenFondo);
            if (escena.sfx) recursos.add(escena.sfx);
            if (escena.bgm) recursos.add(escena.bgm);
            if (escena.ambiente) recursos.add(escena.ambiente);
            if (escena.personajes) {
                escena.personajes.forEach(p => recursos.add(p.sprite));
            }
        });

        const promesas = [];
        const totalRecursos = recursos.size;
        let recursosCargados = 0;
        
        const barra = this.elementosDOM.pantallaPrecarga.querySelector('#precarga-barra');
        const texto = this.elementosDOM.pantallaPrecarga.querySelector('#precarga-texto');

        recursos.forEach(url => {
            const promesa = new Promise((resolve) => {
                const esAudio = /\.(mp3|wav|ogg)$/.test(url);
                const elemento = esAudio ? new Audio() : new Image();
                
                const onCargado = () => {
                    recursosCargados++;
                    const porcentaje = (recursosCargados / totalRecursos) * 100;
                    barra.style.width = `${porcentaje}%`;
                    resolve();
                };

                elemento.onload = onCargado;
                elemento.onerror = onCargado; // Contamos los errores como "cargados" para no bloquear el juego
                if (esAudio) {
                    elemento.oncanplaythrough = onCargado;
                }
                
                elemento.src = url;
            });
            promesas.push(promesa);
        });

        texto.textContent = `Cargando 0 / ${totalRecursos}`;

        // Actualizar el contador de texto a medida que se cargan los recursos
        let cargadosParaTexto = 0;
        promesas.forEach(p => p.then(() => {
            cargadosParaTexto++;
            texto.textContent = `Cargando ${cargadosParaTexto} / ${totalRecursos}`;
        }));

        await Promise.all(promesas);
    }

    inicializarOpciones() {
    const aplicarVolumenBGM = (volumen) => {
        this.canalesBGM.forEach(canal => canal.volume = volumen);
    };

    const opcionesGuardadas = localStorage.getItem('opciones_vn');
    if (opcionesGuardadas) {
        const opciones = JSON.parse(opcionesGuardadas);
        
        this.elementosDOM.sliderVolumenBGM.value = opciones.volumenBgm;
        this.elementosDOM.sliderVolumenAmbiente.value = opciones.volumenAmbiente;
        this.elementosDOM.sliderVolumenSFX.value = opciones.volumenSfx;
        this.elementosDOM.sliderVelocidadTexto.value = 110 - opciones.velocidadTexto;
        
        aplicarVolumenBGM(opciones.volumenBgm);
        this.elementosDOM.audioSFX.volume = opciones.volumenSfx;
        this.velocidadTexto = opciones.velocidadTexto;
    } else {
        aplicarVolumenBGM(this.elementosDOM.sliderVolumenBGM.value);
        this.elementosDOM.audioAmbiente.volume = this.elementosDOM.sliderVolumenAmbiente.value;
        this.elementosDOM.audioSFX.volume = this.elementosDOM.sliderVolumenSFX.value;
        this.velocidadTexto = 110 - this.elementosDOM.sliderVelocidadTexto.value;
    }

    this.elementosDOM.sliderVolumenBGM.addEventListener('input', (e) => {
        aplicarVolumenBGM(e.target.value);
        this.guardarOpciones();
    });
    this.elementosDOM.sliderVolumenAmbiente.addEventListener('input', (e) => {
        this.elementosDOM.audioAmbiente.volume = e.target.value;
        this.guardarOpciones();
    });
    this.elementosDOM.sliderVolumenSFX.addEventListener('input', (e) => {
        this.elementosDOM.audioSFX.volume = e.target.value;
        this.guardarOpciones();
    });
    this.elementosDOM.sliderVelocidadTexto.addEventListener('input', (e) => {
        this.velocidadTexto = 110 - e.target.value;
        this.guardarOpciones();
    });

    this.elementosDOM.botonVolverOpciones.addEventListener('click', () => this.cerrarMenuOpciones());
    this.elementosDOM.botonOpcionesJuego.addEventListener('click', () => this.abrirMenuOpciones());
}
    guardarOpciones() {
    const opciones = {
        volumenBgm: this.elementosDOM.sliderVolumenBGM.value,
        volumenAmbiente: this.elementosDOM.sliderVolumenAmbiente.value,
        volumenSfx: this.elementosDOM.sliderVolumenSFX.value,
        velocidadTexto: this.velocidadTexto
    };
    localStorage.setItem('opciones_vn', JSON.stringify(opciones));
}

    abrirMenuOpciones() {
        this.elementosDOM.pantallaOpciones.classList.remove('oculta');
    }

    cerrarMenuOpciones() {
        this.elementosDOM.pantallaOpciones.classList.add('oculta');
    }

    conectarControlesUI() {
        this.elementosDOM.botonGuardar.addEventListener('click', () => this.abrirMenu('guardar'));
        this.elementosDOM.botonCargar.addEventListener('click', () => this.abrirMenu('cargar'));
        this.elementosDOM.botonCerrarMenu.addEventListener('click', () => this.cerrarMenu());
    }

    reiniciarVariables() {
        this.variables = {
            afecto_sayori: 0,
            afecto_monika: 0,
            dije_halago: false,
            tiene_poema: false,
        };
        console.log("Variables del juego reiniciadas:", this.variables);
    }
    
    async transicionEscena(id) {
        this.superposicion.classList.add('activa');
        await new Promise(resolve => setTimeout(resolve, 500));
        await this.avanzarEscena(id);
        this.superposicion.classList.remove('activa');
    }

async avanzarEscena(id) {
    if (id === "volver_al_menu") {
        this.volverAlMenuPrincipal(false);
        return;
    }
    let escena = this.guion.find(escena => escena.id === id);
    if (!escena) {
        console.error(`No se encontró la escena con el id: ${id}`);
        return;
    }
    this.escenaActual = escena;

    if (escena.hasOwnProperty('spriteHablandoAutomatico')) {
        this.spriteHablandoAutomatico = escena.spriteHablandoAutomatico;
    }

    this.gestionarAudio();
    
    if (escena.tipo === 'creditos') {
        await this.mostrarCreditos(escena);
        return;
    }
    if (escena.tipo === 'mostrar_cg') {
        await this.mostrarCG(escena.imagen);
        await this.avanzarEscena(escena.siguiente);
        return;
    }
    if (escena.tipo === 'imagen') {
        await this.mostrarImagen(escena.imagen);
        await this.avanzarEscena(escena.siguiente);
        return;
    }
    if (escena.tipo === 'operacion') {
        this.procesarEfectos(escena.efectos);
        await this.avanzarEscena(escena.siguiente);
        return;
    }
    if (escena.tipo === 'condicion') {
        const siguienteEscenaId = this.evaluarCondiciones(escena);
        await this.avanzarEscena(siguienteEscenaId);
        return;
    }
    if (escena.tipo === 'efecto') {
        await this.procesarEfecto(escena);
        return;
    }
    this.renderizar();
}
    async mostrarImagen(ruta) {
        this.elementosDOM.juegoContainer.classList.add('cg-activo');
        await new Promise(resolve => setTimeout(resolve, 300));

        this.elementosDOM.cgImagen.src = ruta;
        this.elementosDOM.pantallaCG.classList.remove('oculta');

        return new Promise(resolve => {
            const cerrarHandler = async () => {
                this.elementosDOM.pantallaCG.classList.add('oculta');
                this.elementosDOM.pantallaCG.removeEventListener('click', cerrarHandler);
                this.elementosDOM.juegoContainer.classList.remove('cg-activo');
                await new Promise(r => setTimeout(r, 300));
                resolve();
            };
            this.elementosDOM.pantallaCG.addEventListener('click', cerrarHandler);
        });
    }

   async iniciarJuego(urlGuion) {
        this.archivoGuionActual = urlGuion;
        try {
            const respuesta = await fetch(urlGuion);
            if (!respuesta.ok) throw new Error(`Error al cargar el guion: ${respuesta.statusText}`);
            this.guion = await respuesta.json();
            
            if (this.guion && this.guion.length > 0) {
                this.superposicion.classList.remove('activa');
                await new Promise(resolve => setTimeout(resolve, 50));
                await this.avanzarEscena(this.guion[0].id);
            } else {
                console.error("El guion está vacío.");
                this.superposicion.classList.remove('activa');
            }
        } catch (error) {
            console.error("No se pudo iniciar el juego:", error);
            this.superposicion.classList.remove('activa');
        }
    }

    abrirMenu(modo) {
        this.modoMenu = modo;
        this.elementosDOM.tituloMenuGuardado.textContent = modo === 'guardar' ? 'Guardar Partida' : 'Cargar Partida';
        this.renderizarSlots();
        this.elementosDOM.pantallaGuardado.classList.remove('oculta');
    }

    cerrarMenu() {
        this.elementosDOM.pantallaGuardado.classList.add('oculta');
        this.modoMenu = null;
    }

    renderizarSlots() {
        this.elementosDOM.slotsContainer.innerHTML = '';
        for (let i = 1; i <= this.ranurasGuardado; i++) {
            const slotEl = document.createElement('div');
            slotEl.classList.add('slot');
            const datosGuardados = localStorage.getItem(this.prefijoLocalStorage + i);

            if (datosGuardados) {
                const datos = JSON.parse(datosGuardados);
                slotEl.innerHTML = `
                    <strong>Ranura ${i}</strong>
                    <div class="slot-info">Escena: ${datos.idEscenaActual}</div>
                    <div class="slot-fecha">${new Date(datos.timestamp).toLocaleString()}</div>
                `;
            } else {
                slotEl.classList.add('vacio');
                slotEl.textContent = `[ Ranura ${i} Vacía ]`;
            }

            slotEl.addEventListener('click', () => {
                if (this.modoMenu === 'guardar') {
                    this.guardarPartida(i);
                } else if (this.modoMenu === 'cargar' && datosGuardados) {
                    this.cargarPartida(i);
                }
            });
            this.elementosDOM.slotsContainer.appendChild(slotEl);
        }
    }

    guardarPartida(slotId) {
        const estadoJuego = {
            timestamp: Date.now(),
            idEscenaActual: this.escenaActual.id,
            archivoEscena: this.archivoGuionActual,
            personajesEnPantalla: this.escenaActual.personajes || [],
            fondoActual: this.fondoActual,
            bgmActual: this.bgmActual,
            ambienteActual: this.ambienteActual,
            variables: this.variables,
            historialDialogo: this.historialDialogo,
            spriteHablandoAutomatico: this.spriteHablandoAutomatico
        };
        localStorage.setItem(this.prefijoLocalStorage + slotId, JSON.stringify(estadoJuego));
        this.renderizarSlots();
    }


    async cargarPartida(slotId) {
        const datosGuardados = localStorage.getItem(this.prefijoLocalStorage + slotId);
        if (!datosGuardados) return;

        const datos = JSON.parse(datosGuardados);
        
        this.cerrarMenu();
        this.superposicion.classList.add('activa');
        await new Promise(resolve => setTimeout(resolve, 500));

        try {
            if (datos.archivoEscena !== this.archivoGuionActual) {
                const respuesta = await fetch(datos.archivoEscena);
                if (!respuesta.ok) throw new Error(`No se pudo cargar el guion: ${datos.archivoEscena}`);
                this.guion = await respuesta.json();
                this.archivoGuionActual = datos.archivoEscena;
            }

            const escena = this.guion.find(s => s.id === datos.idEscenaActual);
            if (!escena) throw new Error(`Escena con ID ${datos.idEscenaActual} no encontrada.`);
            this.escenaActual = escena;
            
            this.elementosDOM.menuPrincipal.classList.add('oculto');
            this.elementosDOM.juegoContainer.classList.remove('oculto');
            this.elementosDOM.controlesJuego.classList.remove('oculto');

            this.aplicarEstadoCargado(datos);

        } catch (error) {
            console.error("Error al cargar la partida:", error);
        } finally {
            this.superposicion.classList.remove('activa');
        }
    }

    aplicarEstadoCargado(datos) {
        if (this.intervaloTexto) clearInterval(this.intervaloTexto);
        this.animacionTextoEnCurso = false;

        this.fondoActual = datos.fondoActual;
        this.elementosDOM.fondo.style.backgroundImage = `url('${this.fondoActual}')`;
        
        this.reproducirBGM(datos.bgmActual || null);
        this.reproducirAmbiente(datos.ambienteActual || null);

        this.variables = datos.variables || {};
        this.historialDialogo = datos.historialDialogo || [];
        
        this.spriteHablandoAutomatico = datos.spriteHablandoAutomatico !== undefined ? datos.spriteHablandoAutomatico : true;

        this.renderizarPersonajes();
        
        this.elementosDOM.textoDialogo.textContent = this.escenaActual.texto;
        this.elementosDOM.nombrePersonaje.textContent = this.escenaActual.personaje || '';
        
        this.elementosDOM.opcionesContainer.innerHTML = '';
        this.elementosDOM.cuadroDialogo.classList.remove('decision');
        this.elementosDOM.cuadroDialogo.removeEventListener('click', this.manejarAvanceDialogo);
        
        if (this.escenaActual.tipo === 'decision') {
           this.elementosDOM.cuadroDialogo.classList.add('decision');
           this.renderizarOpciones();
        }
        
        if (this.escenaActual.tipo === 'dialogo') {
            this.elementosDOM.cuadroDialogo.addEventListener('click', this.manejarAvanceDialogo);
        }
    }

    obtenerElementosDOM(selectores) {
        const elementos = {};
        for (const key in selectores) {
            elementos[key] = document.querySelector(selectores[key]);
        }
        return elementos;
    }
    
     gestionarAudio() {
        const { bgm, ambiente, sfx } = this.escenaActual;

        if (bgm !== undefined && bgm !== this.bgmActual) {
            this.reproducirBGM(bgm);
        }

        if (ambiente !== undefined && ambiente !== this.ambienteActual) {
            if (ambiente === null || ambiente === "") {
                this.detenerAmbiente();
            } else {
                this.reproducirAmbiente(ambiente);
            }
        }
        
        if (sfx) { this.reproducirSFX(sfx); }
    }

    reproducirBGM(ruta, duracion = 1.5) {
        if (ruta === null || ruta === "") {
            this.detenerBGM(duracion);
            return;
        }
        
        const audioActivo = this.canalesBGM[this.canalBgmActivo];
        const audioInactivo = this.canalesBGM[1 - this.canalBgmActivo];
        
        this.bgmActual = ruta;
        audioInactivo.src = ruta;
        audioInactivo.volume = 0;
        audioInactivo.play().catch(e => console.warn("La reproducción de BGM fue bloqueada."));

        const pasos = 50;
        const pasoTiempo = (duracion * 1000) / pasos;
        const pasoVolumen = this.elementosDOM.sliderVolumenBGM.value / pasos;
        let contador = 0;

        const crossfadeInterval = setInterval(() => {
            contador++;
            const volActivo = audioActivo.volume - pasoVolumen;
            const volInactivo = audioInactivo.volume + pasoVolumen;

            audioActivo.volume = Math.max(0, volActivo);
            audioInactivo.volume = Math.min(this.elementosDOM.sliderVolumenBGM.value, volInactivo);

            if (contador >= pasos) {
                clearInterval(crossfadeInterval);
                audioActivo.pause();
                audioActivo.currentTime = 0;
                this.canalBgmActivo = 1 - this.canalBgmActivo;
            }
        }, pasoTiempo);
    }

     detenerBGM(duracion = 1.5) {
        this.bgmActual = null;
        const audioActivo = this.canalesBGM[this.canalBgmActivo];
        
        let vol = audioActivo.volume;
        if (vol === 0) return;
        const fadeOut = setInterval(() => {
            vol -= 0.05;
            if (vol > 0) {
                audioActivo.volume = vol;
            } else {
                clearInterval(fadeOut);
                audioActivo.pause();
                audioActivo.currentTime = 0;
                audioActivo.volume = this.elementosDOM.sliderVolumenBGM.value;
            }
        }, (duracion * 1000) / 20);
    }

    reproducirAmbiente(ruta) {
        this.ambienteActual = ruta;
        if (this.elementosDOM.audioAmbiente.src.endsWith(encodeURI(ruta))) return;
        this.elementosDOM.audioAmbiente.src = ruta;
        this.elementosDOM.audioAmbiente.play().catch(e => console.warn("La reproducción de ambiente fue bloqueada."));
    }
    reproducirSFX(ruta) {
        const audio = new Audio(ruta);
        audio.volume = this.elementosDOM.sliderVolumenSFX.value;
        audio.play().catch(e => console.warn("La reproducción de SFX fue bloqueada.", e));
    }
    detenerAmbiente() {
        this.ambienteActual = null;
        this.elementosDOM.audioAmbiente.pause();
    }
   async procesarEfecto(escena) {
        if (escena.sfx) {
            this.reproducirSFX(escena.sfx);
        }
        switch (escena.efecto) {
            case 'shake':
                this.elementosDOM.juegoContainer.classList.add('screenshake');
                await new Promise(resolve => setTimeout(resolve, 500));
                this.elementosDOM.juegoContainer.classList.remove('screenshake');
                await this.avanzarEscena(this.escenaActual.siguiente);
                break;
                
            case 'flash':
                const superposicion = this.elementosDOM.superposicion;
                superposicion.style.backgroundColor = escena.color || 'white';
                
                superposicion.classList.add('activa');
                await new Promise(resolve => setTimeout(resolve, 500));

                const duracionPausa = Math.max(0, (escena.duracion || 500) - 500);
                await new Promise(resolve => setTimeout(resolve, duracionPausa));

                await this.avanzarEscena(escena.siguiente);

                superposicion.classList.remove('activa');
                await new Promise(resolve => setTimeout(resolve, 500));

                superposicion.style.backgroundColor = '';
                break;
           default:
            
                const duracionEfecto = Math.max(0, (escena.duracion || 500) - 500);
                await new Promise(resolve => setTimeout(resolve, duracionEfecto));
                this.avanzarEscena(this.escenaActual.siguiente);
                break;
        }
    }
    
    evaluarCondicion(condicionStr) {
        const partes = condicionStr.split(' ');
        if (partes.length !== 3) return false;

        const [nombreVar, operador, valorStr] = partes;
        const valorVar = this.variables[nombreVar];
        
        let valorCondicion;
        if (!isNaN(parseFloat(valorStr))) {
            valorCondicion = parseFloat(valorStr);
        } else if (valorStr === 'true') {
            valorCondicion = true;
        } else if (valorStr === 'false') {
            valorCondicion = false;
        } else {
            valorCondicion = valorStr;
        }

        switch (operador) {
            case '>=': return valorVar >= valorCondicion;
            case '<=': return valorVar <= valorCondicion;
            case '>': return valorVar > valorCondicion;
            case '<': return valorVar < valorCondicion;
            case '==': return valorVar == valorCondicion;
            case '!=': return valorVar != valorCondicion;
            default: return false;
        }
    }

    evaluarCondiciones(escena) {
        for (const rama of escena.ramas) {
            if (this.evaluarCondicion(rama.condicion)) {
                return rama.siguiente;
            }
        }
        return escena.por_defecto;
    }


    renderizar() {
        const { fondo, nombrePersonaje, opcionesContainer, cuadroDialogo } = this.elementosDOM;
        if (this.escenaActual.hasOwnProperty('imagenFondo')) {
            this.fondoActual = this.escenaActual.imagenFondo;
            fondo.style.backgroundImage = `url('${this.fondoActual}')`;
        }
        this.renderizarPersonajes();
        nombrePersonaje.textContent = this.escenaActual.personaje || '';
        opcionesContainer.innerHTML = '';
        cuadroDialogo.removeEventListener('click', this.manejarAvanceDialogo);
        cuadroDialogo.classList.remove('decision');

        if (this.escenaActual.tipo === 'dialogo') {
            this.mostrarTextoAnimado(this.escenaActual.texto);
            cuadroDialogo.addEventListener('click', this.manejarAvanceDialogo);
        } else if (this.escenaActual.tipo === 'decision') {
            cuadroDialogo.classList.add('decision');
            this.mostrarTextoAnimado(this.escenaActual.texto, () => this.renderizarOpciones());
        }
    }

    renderizarOpciones() {
        const { opcionesContainer } = this.elementosDOM;
        opcionesContainer.innerHTML = '';
        this.escenaActual.opciones.forEach(opcion => {
            if (opcion.condicion && !this.evaluarCondicion(opcion.condicion)) return;
            const boton = document.createElement('button');
            boton.textContent = opcion.texto;
            boton.addEventListener('click', () => {
                this.procesarEfectos(opcion.efectos);
                this.transicionEscena(opcion.siguiente);
            });
            opcionesContainer.appendChild(boton);
        });
    }
    
   renderizarPersonajes() {
        const transicionRapida = this.escenaActual.transicionPersonajes === false;

        if (transicionRapida) {
            Object.values(this.elementosPersonajes).forEach(el => {
                el.style.transition = 'none';
            });
        }

        const hablante = this.escenaActual.personaje;
        const personajesEnEscena = this.escenaActual.personajes || [];
        const posicionesEnEscena = new Set(personajesEnEscena.map(p => p.posicion));

        for (const pos in this.elementosPersonajes) {
            if (!posicionesEnEscena.has(pos)) {
                this.elementosPersonajes[pos].classList.remove('visible', 'activo', 'inactivo');
            }
        }

        personajesEnEscena.forEach(personajeData => {
            const el = this.elementosPersonajes[personajeData.posicion];
            if (!el) return;

            let estadoFinal = 'inactivo';
            if (personajeData.estado) {
                estadoFinal = personajeData.estado;
            } else {
                if (hablante && hablante !== "Narrador" && personajeData.nombre === hablante) {
                    estadoFinal = 'activo';
                }
            }
            
            if (estadoFinal === 'activo') {
                el.classList.add('activo');
                el.classList.remove('inactivo');
            } else {
                el.classList.add('inactivo');
                el.classList.remove('activo');
            }

            let spriteFinal = personajeData.sprite;
            
            if (estadoFinal === 'activo' && this.spriteHablandoAutomatico) {
                spriteFinal = personajeData.sprite.replace(/_([^_]+)\.(png|webp|jpg)$/, '_hablando.$2');
            }
            
            if (!el.src.endsWith(encodeURI(spriteFinal))) {
                el.src = spriteFinal;
            }
            el.classList.add('visible');
        });

        if (transicionRapida) {
            setTimeout(() => {
                Object.values(this.elementosPersonajes).forEach(el => {
                    el.style.transition = '';
                });
            }, 50);
        }
    }

     manejarAvanceDialogo() {
        if (this.animacionTextoEnCurso) {
            clearInterval(this.intervaloTexto);
            this.animacionTextoEnCurso = false;
            this.elementosDOM.textoDialogo.textContent = this.escenaActual.texto;
            const hablante = this.escenaActual.personaje || "Narrador";
            if (!this.historialDialogo.some(e => e.texto === this.escenaActual.texto)) {
                 this.historialDialogo.push({ personaje: hablante, texto: this.escenaActual.texto });
            }
             if (this.escenaActual.tipo === 'decision') {
                this.renderizarOpciones();
             }
            return;
        }

        if (this.escenaActual.tipo === 'dialogo' && this.escenaActual.siguiente) {
            const siguienteId = this.escenaActual.siguiente;
            const siguienteEscena = this.guion.find(escena => escena.id === siguienteId);

            if (siguienteEscena && siguienteEscena.imagenFondo && siguienteEscena.imagenFondo !== this.fondoActual) {
                this.transicionEscena(siguienteId);
            } else {
                this.avanzarEscena(siguienteId);
            }
        }
    }
        mostrarTextoAnimado(texto, alTerminar) {
    if (this.intervaloTexto) clearInterval(this.intervaloTexto);
    
    this.elementosDOM.textoDialogo.textContent = '';
    this.animacionTextoEnCurso = true;
    let i = 0;

    this.intervaloTexto = setInterval(() => {
        if (i < texto.length) {
            this.elementosDOM.textoDialogo.textContent += texto.charAt(i);
            i++;
        } else {
            clearInterval(this.intervaloTexto);
            this.animacionTextoEnCurso = false;
            const hablante = this.escenaActual.personaje || "Narrador";
                this.historialDialogo.push({ personaje: hablante, texto: texto });
            if (alTerminar) {
                alTerminar();
            }
        }
        }, this.velocidadTexto);
    }

    abrirHistorial() {
        this.elementosDOM.logDialogo.innerHTML = '';
        this.historialDialogo.forEach(entrada => {
            const el = document.createElement('div');
            el.classList.add('log-entrada');
            el.innerHTML = `<div class="log-personaje">${entrada.personaje}</div><p>${entrada.texto}</p>`;
            this.elementosDOM.logDialogo.appendChild(el);
        });
        this.elementosDOM.pantallaHistorial.classList.remove('oculta');
        this.elementosDOM.logDialogo.scrollTop = this.elementosDOM.logDialogo.scrollHeight;
    }

    cerrarHistorial() {
        this.elementosDOM.pantallaHistorial.classList.add('oculta');
    }

    abrirGaleria() {
        this.elementosDOM.gridGaleria.innerHTML = '';
        this.listaMaestraCGs.forEach(rutaCG => {
            const el = document.createElement('div');
            if (this.cgsDesbloqueados.includes(rutaCG)) {
                el.innerHTML = `<img src="${rutaCG}" class="miniatura-cg">`;
                el.firstElementChild.addEventListener('click', () => this.mostrarCG(rutaCG, false));
            } else {
                el.innerHTML = `<div class="miniatura-cg bloqueado">???</div>`;
            }
            this.elementosDOM.gridGaleria.appendChild(el);
        });
        this.elementosDOM.pantallaGaleria.classList.remove('oculta');
    }

    cerrarGaleria() {
        this.elementosDOM.pantallaGaleria.classList.add('oculta');
    }

    async mostrarCG(ruta, desbloquear = true) {
    this.elementosDOM.juegoContainer.classList.add('cg-activo');
    await new Promise(resolve => setTimeout(resolve, 300));

    this.elementosDOM.cgImagen.src = ruta;
    this.elementosDOM.pantallaCG.classList.remove('oculta');

    if (desbloquear && !this.cgsDesbloqueados.includes(ruta)) {
        this.cgsDesbloqueados.push(ruta);
        localStorage.setItem('cgs_desbloqueados_vn', JSON.stringify(this.cgsDesbloqueados));
    }

    return new Promise(resolve => {
        const cerrarHandler = async () => {
            this.elementosDOM.pantallaCG.classList.add('oculta');
            this.elementosDOM.pantallaCG.removeEventListener('click', cerrarHandler);
            
            this.elementosDOM.juegoContainer.classList.remove('cg-activo');
            await new Promise(r => setTimeout(r, 300));
            
            resolve();
        };
        this.elementosDOM.pantallaCG.addEventListener('click', cerrarHandler);
    });
}
async volverAlMenuPrincipal(confirmar = true) {
    if (confirmar) {
        const confirmacion = confirm("¿Estás seguro de que quieres volver al menú principal? Perderás el progreso no guardado.");
        if (!confirmacion) {
            return;
        }
    }

    this.superposicion.classList.add('activa');
    await new Promise(resolve => setTimeout(resolve, 500));

    this.detenerBGM();
    this.historialDialogo = [];
    
    this.elementosDOM.juegoContainer.classList.add('oculto');
    this.elementosDOM.controlesJuego.classList.add('oculto');
    
    this.elementosDOM.menuPrincipal.classList.remove('oculto');
    
    this.superposicion.classList.remove('activa');
}
    inicializarAvisoFullscreen() {
        const avisoOverlay = document.querySelector('#aviso-fullscreen');
        const botonCerrar = document.querySelector('#boton-cerrar-aviso');

        if (localStorage.getItem('avisoFullscreenVisto') !== 'true') {
            avisoOverlay.classList.remove('oculta');
        }

        botonCerrar.addEventListener('click', () => {
            avisoOverlay.classList.add('oculta');
            localStorage.setItem('avisoFullscreenVisto', 'true');
        });
    }
   procesarEfectos(efectos) {
        if (!efectos) return;

        efectos.forEach(efecto => {
            const { variable, operacion, valor } = efecto;
            
            if (this.variables[variable] === undefined) {
                if (typeof valor === 'number') {
                    this.variables[variable] = 0;
                } else {
                    this.variables[variable] = null;
                }
            }

            switch (operacion) {
                case 'sumar':
                    this.variables[variable] += valor;
                    break;
                case 'restar':
                    this.variables[variable] -= valor;
                    break;
                case 'asignar':
                    this.variables[variable] = valor;
                    break;
                default:
                    console.warn(`Operación desconocida: ${operacion}`);
            }
        });
    }
    
    async mostrarCreditos(escena) {
        this.elementosDOM.juegoContainer.classList.add('oculto');
        this.elementosDOM.controlesJuego.classList.add('oculto');
        this.detenerBGM();

        this.elementosDOM.pantallaCreditos.classList.remove('oculta');

        const titulo = this.elementosDOM.pantallaCreditos.querySelector('.creditos-titulo');
        const contenido = this.elementosDOM.pantallaCreditos.querySelector('.creditos-contenido');

        setTimeout(() => {
            if (escena.sfx) {
                this.reproducirSFX(escena.sfx);
            }
            titulo.classList.add('animar-titulo');
            contenido.classList.add('animar-creditos');
        }, 3000);

        const tiempoTotal = 3000 + 24000;
        setTimeout(() => {
            this.elementosDOM.pantallaCreditos.classList.add('oculta');
            titulo.classList.remove('animar-titulo');
            contenido.classList.remove('animar-creditos');
            this.volverAlMenuPrincipal(false);
        }, tiempoTotal);
    }
}
