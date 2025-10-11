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
                    this.reiniciarVariables(); 
                    this.reproducirSFX('assets/sfx/inicio_partida.mp3');
                    
                    this.superposicion.classList.add('activa');
                    await new Promise(resolve => setTimeout(resolve, 600));
                    
                    menu.classList.add('oculto');
                    this.elementosDOM.juegoContainer.classList.remove('oculto');
                    this.elementosDOM.controlesJuego.classList.remove('oculto');
                    
                    this.archivoGuionActual = 'scenes/capitulo1.json';
                    try {
                        const respuesta = await fetch(this.archivoGuionActual);
                        if (!respuesta.ok) throw new Error(`Error al cargar el guion: ${respuesta.statusText}`);
                        this.guion = await respuesta.json();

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
                        
                        // --- ¡CORRECCIÓN PARA EL JUEGO ATASCADO! ---
                        // Preparamos la siguiente escena mientras la pantalla está en negro...
                        await this.avanzarEscena(primeraEscena.siguiente);
                        // ...y AHORA hacemos el fade-in para revelarla.
                        this.superposicion.classList.remove('activa');

                    } catch (error) {
                        console.error("No se pudo iniciar el juego:", error);
                        this.superposicion.classList.remove('activa');
                    }
                    break;
                    
                // ... el resto de los 'case' no cambian ...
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

// EN: src/motor.js

    inicializarOpciones() {
    // --- ¡ESTE MÉTODO COMPLETO HA SIDO CORREGIDO! ---

    // Función auxiliar para aplicar el volumen a AMBOS canales de BGM
    const aplicarVolumenBGM = (volumen) => {
        this.canalesBGM.forEach(canal => canal.volume = volumen);
    };

    const opcionesGuardadas = localStorage.getItem('opciones_vn');
    if (opcionesGuardadas) {
        const opciones = JSON.parse(opcionesGuardadas);
        
        // Cargar y aplicar valores guardados
        this.elementosDOM.sliderVolumenBGM.value = opciones.volumenBgm;
        this.elementosDOM.sliderVolumenAmbiente.value = opciones.volumenAmbiente;
        this.elementosDOM.sliderVolumenSFX.value = opciones.volumenSfx;
        this.elementosDOM.sliderVelocidadTexto.value = 110 - opciones.velocidadTexto;
        
        // Aplicar a los elementos de audio correctos
        aplicarVolumenBGM(opciones.volumenBgm);
        this.elementosDOM.audioSFX.volume = opciones.volumenSfx;
        this.velocidadTexto = opciones.velocidadTexto;
    } else {
        // Aplicar valores por defecto de los sliders
        aplicarVolumenBGM(this.elementosDOM.sliderVolumenBGM.value);
        this.elementosDOM.audioAmbiente.volume = this.elementosDOM.sliderVolumenAmbiente.value;
        this.elementosDOM.audioSFX.volume = this.elementosDOM.sliderVolumenSFX.value;
        this.velocidadTexto = 110 - this.elementosDOM.sliderVelocidadTexto.value;
    }

    // Añadir listeners para guardar cambios en tiempo real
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
    // --- ¡ESTE MÉTODO COMPLETO HA SIDO CORREGIDO! ---
    const opciones = {
        // Lee el valor directamente del slider, que es la fuente de verdad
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

    // --- Modificación a conectarControlesUI ---
    // La conexión del menú de guardado/carga se mantiene
    conectarControlesUI() {
        this.elementosDOM.botonGuardar.addEventListener('click', () => this.abrirMenu('guardar'));
        this.elementosDOM.botonCargar.addEventListener('click', () => this.abrirMenu('cargar'));
        this.elementosDOM.botonCerrarMenu.addEventListener('click', () => this.cerrarMenu());
    }

     // --- NUEVO: Método para reiniciar las variables del juego ---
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
        // 1. Inicia la transición a negro.
        this.superposicion.classList.add('activa');
        // 2. ¡CRÍTICO! Espera a que la animación termine y la pantalla esté completamente negra.
        await new Promise(resolve => setTimeout(resolve, 500)); 

        // 3. MIENTRAS la pantalla está en negro, prepara la nueva escena (cambia fondo, personajes, etc.).
        await this.avanzarEscena(id);

        // 4. Inicia la transición de vuelta (fade-in) para revelar la nueva escena ya lista.
        this.superposicion.classList.remove('activa');
    }

async avanzarEscena(id) {
    let escena = this.guion.find(escena => escena.id === id);
    if (!escena) {
        console.error(`No se encontró la escena con el id: ${id}`);
        return;
    }
    this.escenaActual = escena;

    // --- ¡NUEVA LÓGICA DEL INTERRUPTOR! ---
    // Comprueba si la escena actual tiene la propiedad para cambiar el modo.
    if (escena.hasOwnProperty('spriteHablandoAutomatico')) {
        this.spriteHablandoAutomatico = escena.spriteHablandoAutomatico;
        console.log(`Sprite Hablando Automático ahora está: ${this.spriteHablandoAutomatico ? 'ACTIVADO' : 'DESACTIVADO'}`);
    }

    this.gestionarAudio();

    // El resto del método no cambia...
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
    if (escena.tipo === 'creditos') {
        await this.mostrarCreditos(escena);
        return; // Detiene la ejecución para que no intente renderizar como diálogo
    }
    this.renderizar();
}
    async mostrarImagen(ruta) {
        // Esta función es idéntica a mostrarCG, pero SIN la lógica de desbloqueo.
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

    /**
     * Inicia el juego cargando un archivo de guion de forma asíncrona.
     * @param {string} urlGuion - La ruta al archivo JSON del guion a cargar.
     */
     // --- CORRECCIÓN: Lógica de INICIAR JUEGO ---
   async iniciarJuego(urlGuion) {
    this.archivoGuionActual = urlGuion;
    try {
        const respuesta = await fetch(urlGuion);
        if (!respuesta.ok) throw new Error(`Error al cargar el guion: ${urlGuion}`);
        this.guion = await respuesta.json();
        
        if (this.guion && this.guion.length > 0) {
            // --- ¡NUEVO! ---
            // La pantalla ya está en negro. Aprovechamos para precargar todo.
            // Puedes añadir un texto "Cargando..." aquí si quieres.
            await this.precargarRecursos();
            
            // Una vez precargado, avanzamos a la primera escena.
            await this.avanzarEscena(this.guion[0].id);
        } else {
            console.error("El guion está vacío.");
        }
    } catch (error) {
        console.error("No se pudo iniciar el juego:", error);
    } finally {
        // Quitar la pantalla negra para revelar el juego ya cargado.
        this.superposicion.classList.remove('activa');
    }
}

    // --- NUEVO: Lógica del Menú de Guardado/Carga ---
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

    // --- INTEGRACIÓN CON GUARDADO Y CARGA ---
    guardarPartida(slotId) {
        const estadoJuego = {
            timestamp: Date.now(),
            idEscenaActual: this.escenaActual.id,
            archivoEscena: this.archivoGuionActual,
            personajesEnPantalla: this.escenaActual.personajes || [],
            fondoActual: this.fondoActual,
            bgmActual: this.bgmActual,
            ambienteActual: this.ambienteActual, // Importante añadir ambiente también
            variables: this.variables,
            historialDialogo: this.historialDialogo,
            // --- ¡CORRECCIÓN CLAVE AQUÍ! ---
            // Añadimos el estado del interruptor al archivo de guardado.
            spriteHablandoAutomatico: this.spriteHablandoAutomatico
        };
        localStorage.setItem(this.prefijoLocalStorage + slotId, JSON.stringify(estadoJuego));
        this.renderizarSlots();
    }


    // --- CORRECCIÓN 2: Lógica de CARGAR PARTIDA ---
    async cargarPartida(slotId) {
        const datosGuardados = localStorage.getItem(this.prefijoLocalStorage + slotId);
        if (!datosGuardados) return;

        const datos = JSON.parse(datosGuardados);
        
        // Cierra el menú de carga y activa la transición a negro
        this.cerrarMenu();
        this.superposicion.classList.add('activa');
        await new Promise(resolve => setTimeout(resolve, 500));

        try {
            // Carga el guion si es necesario
            if (datos.archivoEscena !== this.archivoGuionActual) {
                const respuesta = await fetch(datos.archivoEscena);
                if (!respuesta.ok) throw new Error(`No se pudo cargar el guion: ${datos.archivoEscena}`);
                this.guion = await respuesta.json();
                this.archivoGuionActual = datos.archivoEscena;
            }

            const escena = this.guion.find(s => s.id === datos.idEscenaActual);
            if (!escena) throw new Error(`Escena con ID ${datos.idEscenaActual} no encontrada.`);
            this.escenaActual = escena;
            
            // --- ¡AQUÍ ESTÁ LA CLAVE! ---
            // Nos aseguramos de que la vista del juego esté activa y el menú principal oculto
            this.elementosDOM.menuPrincipal.classList.add('oculto');
            this.elementosDOM.juegoContainer.classList.remove('oculto');
            this.elementosDOM.controlesJuego.classList.remove('oculto');

            // Aplicamos todos los datos de la partida guardada
            this.aplicarEstadoCargado(datos);

        } catch (error) {
            console.error("Error al cargar la partida:", error);
        } finally {
            // Revela la escena cargada
            this.superposicion.classList.remove('activa');
        }
    }

    aplicarEstadoCargado(datos) {
        if (this.intervaloTexto) clearInterval(this.intervaloTexto);
        this.animacionTextoEnCurso = false;

        this.fondoActual = datos.fondoActual;
        this.elementosDOM.fondo.style.backgroundImage = `url('${this.fondoActual}')`;
        
        // Restaurar BGM y Ambiente
        this.reproducirBGM(datos.bgmActual || null);
        this.reproducirAmbiente(datos.ambienteActual || null);

        this.variables = datos.variables || {};
        this.historialDialogo = datos.historialDialogo || [];
        
        // --- ¡CORRECCIÓN CLAVE AQUÍ! ---
        // Restauramos el estado del interruptor. 
        // Si el guardado es antiguo y no tiene la propiedad, vuelve al valor por defecto (true).
        this.spriteHablandoAutomatico = datos.spriteHablandoAutomatico !== undefined ? datos.spriteHablandoAutomatico : true;

        this.renderizarPersonajes(); // Debe ir después de restaurar el interruptor
        
        this.elementosDOM.textoDialogo.textContent = this.escenaActual.texto;
        this.elementosDOM.nombrePersonaje.textContent = this.escenaActual.personaje || '';
        
        this.elementosDOM.opcionesContainer.innerHTML = '';
        this.elementosDOM.cuadroDialogo.classList.remove('decision');
        this.elementosDOM.cuadroDialogo.removeEventListener('click', this.manejarAvanceDialogo);
        
        if (this.escenaActual.tipo === 'decision') {
           this.elementosDOM.cuadroDialogo.classList.add('decision');
           this.renderizarOpciones(); // Usamos la función que ya gestiona las opciones condicionales
        }
        
        if (this.escenaActual.tipo === 'dialogo') {
            this.elementosDOM.cuadroDialogo.addEventListener('click', this.manejarAvanceDialogo);
        }
    }

    /**
     * Obtiene y almacena las referencias a los elementos del DOM.
     * @param {Object} selectores - El objeto con los selectores.
     * @returns {Object} Un objeto con las referencias a los nodos del DOM.
     */
    obtenerElementosDOM(selectores) {
        const elementos = {};
        for (const key in selectores) {
            elementos[key] = document.querySelector(selectores[key]);
        }
        return elementos;
    }
    
     gestionarAudio() {
        const { bgm, ambiente, sfx } = this.escenaActual;

        // Gestión de BGM (ahora usa crossfade)
        if (bgm !== undefined && bgm !== this.bgmActual) {
            this.reproducirBGM(bgm); // El método se encarga de la lógica de parar o cambiar
        }

        // Gestión de Ambiente
        if (ambiente !== undefined && ambiente !== this.ambienteActual) {
            if (ambiente === null || ambiente === "") {
                this.detenerAmbiente();
            } else {
                this.reproducirAmbiente(ambiente);
            }
        }
        
        if (sfx) { this.reproducirSFX(sfx); }
    }

    // --- MÉTODO DE CROSSFADE PARA BGM ---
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
                this.canalBgmActivo = 1 - this.canalBgmActivo; // Cambiamos el canal activo
            }
        }, pasoTiempo);
    }

     detenerBGM(duracion = 1.5) {
        this.bgmActual = null;
        const audioActivo = this.canalesBGM[this.canalBgmActivo];
        
        // Simple fade-out para el canal activo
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
        // --- ¡CORRECCIÓN PARA EL SONIDO ENTRECORTADO! ---
        // Se crea un objeto de Audio nuevo para cada efecto de sonido.
        // Esto permite que varios sonidos se reproduzcan a la vez sin cortarse.
        const audio = new Audio(ruta);
        audio.volume = this.elementosDOM.sliderVolumenSFX.value;
        audio.play().catch(e => console.warn("La reproducción de SFX fue bloqueada.", e));
    }
    detenerAmbiente() {
        this.ambienteActual = null;
        this.elementosDOM.audioAmbiente.pause();
    }
     // --- NUEVO: Procesador de Efectos de Variables ---
   async procesarEfecto(escena) {
        if (escena.sfx) {
            this.reproducirSFX(escena.sfx);
        }
        switch (escena.efecto) {
            case 'shake':
                this.elementosDOM.juegoContainer.classList.add('screenshake');
                await new Promise(resolve => setTimeout(resolve, 500));
                this.elementosDOM.juegoContainer.classList.remove('screenshake');
                // Después del shake, usamos la transición estándar para evitar saltos bruscos.
                await this.avanzarEscena(this.escenaActual.siguiente);
                break;
                
            case 'flash':
                const superposicion = this.elementosDOM.superposicion;
                superposicion.style.backgroundColor = escena.color || 'white';
                
                // 1. Hacemos que la pantalla se vuelva blanca suavemente.
                superposicion.classList.add('activa');
                await new Promise(resolve => setTimeout(resolve, 500));

                // 2. Mantenemos la pantalla en blanco por la duración que especificaste.
                const duracionPausa = Math.max(0, (escena.duracion || 500) - 500);
                await new Promise(resolve => setTimeout(resolve, duracionPausa));

                // 3. Preparamos la siguiente escena (con su nuevo fondo) mientras todo está en blanco.
                await this.avanzarEscena(escena.siguiente);

                // 4. Hacemos la transición de vuelta para revelar la nueva escena.
                superposicion.classList.remove('activa');
                await new Promise(resolve => setTimeout(resolve, 500));

                // 5. Limpiamos el color para que las futuras transiciones a negro funcionen.
                superposicion.style.backgroundColor = ''; 
                break;
                 // --- ¡NUEVA LÓGICA AQUÍ! ---
           default:
            
                const duracionEfecto = Math.max(0, (escena.duracion || 500) - 500);
                await new Promise(resolve => setTimeout(resolve, duracionEfecto));
                this.avanzarEscena(this.escenaActual.siguiente);
                break;
        }
    }
    
    // --- NUEVO: Evaluador de Condiciones ---
    evaluarCondicion(condicionStr) {
        const partes = condicionStr.split(' ');
        if (partes.length !== 3) return false;

        const [nombreVar, operador, valorStr] = partes;
        const valorVar = this.variables[nombreVar];
        
        // Convertir el valor del JSON a su tipo correcto (número, booleano, etc.)
        let valorCondicion;
        if (!isNaN(parseFloat(valorStr))) {
            valorCondicion = parseFloat(valorStr);
        } else if (valorStr === 'true') {
            valorCondicion = true;
        } else if (valorStr === 'false') {
            valorCondicion = false;
        } else {
            valorCondicion = valorStr; // Comparación de strings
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
                return rama.siguiente; // Devuelve el ID de la primera condición que se cumple
            }
        }
        return escena.por_defecto; // Si ninguna se cumple, devuelve la por defecto
    }


// El método `renderizar` se simplifica para llamar a la función que muestra opciones.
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
                // Las decisiones usan la transición lenta con fade
                this.transicionEscena(opcion.siguiente);
            });
            opcionesContainer.appendChild(boton);
        });
    }
    
    // --- NUEVO MÉTODO PARA RENDERIZAR PERSONAJES ---
        /**
     * Gestiona la visibilidad, estado y sprites de los personajes en pantalla.
     * Esta función ahora controla:
     * 1. Quién aparece y desaparece.
     * 2. Quién está hablando (.hablando) y quién escucha (.escuchando).
     * 3. El cambio dinámico al sprite "_hablando.png" para el hablante.
     */
    // --- ¡MÉTODO REFACTORIZADO! ---
   renderizarPersonajes() {
        // --- INICIO DE LA NUEVA LÓGICA ---
        // Comprueba si la escena actual pide una transición instantánea.
        const transicionRapida = this.escenaActual.transicionPersonajes === false;

        if (transicionRapida) {
            // Desactiva temporalmente la animación en TODOS los personajes.
            Object.values(this.elementosPersonajes).forEach(el => {
                el.style.transition = 'none';
            });
        }
        // --- FIN DE LA NUEVA LÓGICA ---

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

        // --- INICIO DE LA LÓGICA DE RESTAURACIÓN ---
        if (transicionRapida) {
            // Usamos un pequeño retraso para que el navegador procese el cambio de visibilidad
            // y LUEGO restauramos la animación para la siguiente escena.
            setTimeout(() => {
                Object.values(this.elementosPersonajes).forEach(el => {
                    el.style.transition = ''; // Vuelve a usar el estilo de la hoja CSS.
                });
            }, 50); // Un retraso muy corto es suficiente.
        }
        // --- FIN DE LA LÓGICA DE RESTAURACIÓN ---
    }

     // --- LÓGICA DE AVANCE ACTUALIZADA PARA LA MÁQUINA DE ESCRIBIR ---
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

            // ¡AQUÍ ESTÁ LA MAGIA!
            // Comprueba si la siguiente escena existe, si tiene un fondo, y si ese fondo es DIFERENTE al actual.
            if (siguienteEscena && siguienteEscena.imagenFondo && siguienteEscena.imagenFondo !== this.fondoActual) {
                // Si el fondo va a cambiar, usa la transición LENTA y suave.
                this.transicionEscena(siguienteId);
            } else {
                // Si el fondo es el mismo, usa el avance RÁPIDO sin fundido.
                this.avanzarEscena(siguienteId);
            }
        }
    }
 // --- NUEVO: MÉTODO PARA EFECTO MÁQUINA DE ESCRIBIR ---
        mostrarTextoAnimado(texto, alTerminar) { // Añadimos el parámetro "alTerminar"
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
            // --- ¡CAMBIO AQUÍ! ---
            // Si nos pasaron una función "alTerminar", la ejecutamos ahora.
            if (alTerminar) {
                alTerminar();
            }
        }
        }, this.velocidadTexto);
    }

 // --- NUEVOS MÉTODOS PARA HISTORIAL Y GALERÍA ---
    abrirHistorial() {
        this.elementosDOM.logDialogo.innerHTML = ''; // Limpiar
        this.historialDialogo.forEach(entrada => {
            const el = document.createElement('div');
            el.classList.add('log-entrada');
            el.innerHTML = `<div class="log-personaje">${entrada.personaje}</div><p>${entrada.texto}</p>`;
            this.elementosDOM.logDialogo.appendChild(el);
        });
        this.elementosDOM.pantallaHistorial.classList.remove('oculta');
        // Scroll hasta el final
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
    // 1. Ocultar la interfaz del juego
    this.elementosDOM.juegoContainer.classList.add('cg-activo');
    await new Promise(resolve => setTimeout(resolve, 300)); // Espera a que la UI se desvanezca

    // 2. Mostrar el CG a pantalla completa
    this.elementosDOM.cgImagen.src = ruta;
    this.elementosDOM.pantallaCG.classList.remove('oculta');

    // Lógica de desbloqueo (sin cambios)
    if (desbloquear && !this.cgsDesbloqueados.includes(ruta)) {
        this.cgsDesbloqueados.push(ruta);
        localStorage.setItem('cgs_desbloqueados_vn', JSON.stringify(this.cgsDesbloqueados));
        console.log(`CG Desbloqueado: ${ruta}`);
    }

    // 3. Esperar a que el jugador haga clic para cerrar el CG
    return new Promise(resolve => {
        const cerrarHandler = async () => {
            this.elementosDOM.pantallaCG.classList.add('oculta');
            this.elementosDOM.pantallaCG.removeEventListener('click', cerrarHandler);
            
            // 4. Volver a mostrar la interfaz del juego
            this.elementosDOM.juegoContainer.classList.remove('cg-activo');
            await new Promise(r => setTimeout(r, 300)); // Espera a que la UI reaparezca
            
            resolve(); // Resuelve la promesa para que la historia continúe
        };
        this.elementosDOM.pantallaCG.addEventListener('click', cerrarHandler);
    });
}
async volverAlMenuPrincipal(confirmar = true) {
    // 1. Pedir confirmación al jugador, solo si se requiere
    if (confirmar) {
        const confirmacion = confirm("¿Estás seguro de que quieres volver al menú principal? Perderás el progreso no guardado.");
        if (!confirmacion) {
            return;
        }
    }

    // 2. Iniciar transición a negro
    this.superposicion.classList.add('activa');
    await new Promise(resolve => setTimeout(resolve, 500));

    // 3. Mientras la pantalla está en negro, reseteamos el estado del juego
    this.detenerBGM();
    this.historialDialogo = [];
    
    // Ocultamos la interfaz del juego
    this.elementosDOM.juegoContainer.classList.add('oculto');
    this.elementosDOM.controlesJuego.classList.add('oculto');
    
    // Mostramos el menú principal
    this.elementosDOM.menuPrincipal.classList.remove('oculto');
    
    // 4. Hacemos la transición de entrada para revelar el menú
    this.superposicion.classList.remove('activa');
}
    // Añade este NUEVO método dentro de la clase MotorNovelaVisual
    inicializarAvisoFullscreen() {
        const avisoOverlay = document.querySelector('#aviso-fullscreen');
        const botonCerrar = document.querySelector('#boton-cerrar-aviso');

        // Lógica corregida: Si es la PRIMERA VEZ, mostramos el aviso.
        if (localStorage.getItem('avisoFullscreenVisto') !== 'true') {
            avisoOverlay.classList.remove('oculta'); // Lo hacemos visible
        }

        botonCerrar.addEventListener('click', () => {
            avisoOverlay.classList.add('oculta');
            // Guardamos que ya se ha visto para futuras visitas.
            localStorage.setItem('avisoFullscreenVisto', 'true');
        });
    }
    // --- NUEVO: Procesador de Efectos de Variables ---
   procesarEfectos(efectos) {
        if (!efectos) return; // Si no hay efectos, no hacer nada

        efectos.forEach(efecto => {
            const { variable, operacion, valor } = efecto;
            
            // Inicializar la variable si no existe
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
        console.log("Variables actualizadas:", this.variables); // Para depuración
    }
   async mostrarCreditos(escena) {
    // 1. Oculta la interfaz del juego
    this.elementosDOM.juegoContainer.classList.add('oculto');
    this.elementosDOM.controlesJuego.classList.add('oculto');

    // 2. Detiene la música de fondo
    this.detenerBGM();

    // 3. Muestra la pantalla de créditos (que por ahora solo es un fondo negro)
    this.elementosDOM.pantallaCreditos.classList.remove('oculta');

    // Seleccionamos los elementos que vamos a animar
    const titulo = this.elementosDOM.pantallaCreditos.querySelector('.creditos-titulo');
    const contenido = this.elementosDOM.pantallaCreditos.querySelector('.creditos-contenido');

    // 4. Secuencia de animación
    setTimeout(() => {
        // Después de 3 segundos de pantalla negra...
        if (escena.sfx) {
            this.reproducirSFX(escena.sfx); // Inicia la música de los créditos
        }
        titulo.classList.add('animar-titulo'); // Comienza la animación del título
        contenido.classList.add('animar-creditos'); // Comienza la animación (retrasada) de los créditos
    }, 3000); // 3 segundos de espera

    // 5. El tiempo total para volver al menú será la espera inicial + la duración de los créditos
    const tiempoTotal = 3000 + 24000;
    setTimeout(() => {
        this.elementosDOM.pantallaCreditos.classList.add('oculta');

        // Limpiamos las clases de animación para la próxima vez
        titulo.classList.remove('animar-titulo');
        contenido.classList.remove('animar-creditos');
        
        this.volverAlMenuPrincipal(false); // Vuelve al menú
    }, tiempoTotal);
}
async precargarRecursos() {
    console.log("Iniciando precarga de recursos...");
    const rutasRecursos = new Set(); // Usamos un Set para evitar duplicados

    // 1. Recolectar todas las rutas de los recursos del guion
    this.guion.forEach(escena => {
        if (escena.imagenFondo) rutasRecursos.add(escena.imagenFondo);
        if (escena.imagen) rutasRecursos.add(escena.imagen); // Para CGs e imágenes
        if (escena.bgm) rutasRecursos.add(escena.bgm);
        if (escena.ambiente) rutasRecursos.add(escena.ambiente);
        if (escena.sfx) rutasRecursos.add(escena.sfx);
        if (escena.personajes) {
            escena.personajes.forEach(p => {
                rutasRecursos.add(p.sprite);
                // Añadimos también la versión "_hablando" para precargarla
                const spriteHablando = p.sprite.replace(/_([^_]+)\.(png|webp|jpg)$/, '_hablando.$2');
                if (spriteHablando !== p.sprite) {
                    rutasRecursos.add(spriteHablando);
                }
            });
        }
    });

    // 2. Crear promesas de carga para cada recurso
    const promesasDeCarga = Array.from(rutasRecursos).map(ruta => {
        return new Promise((resolve, reject) => {
            if (ruta.match(/\.(png|webp|jpg|jpeg|gif)$/)) {
                const img = new Image();
                img.onload = () => resolve();
                img.onerror = () => reject(`Error cargando imagen: ${ruta}`);
                img.src = ruta;
            } else if (ruta.match(/\.(mp3|wav|ogg|mpeg)$/)) {
                const audio = new Audio();
                audio.oncanplaythrough = () => resolve();
                audio.onerror = () => reject(`Error cargando audio: ${ruta}`);
                audio.src = ruta;
            } else {
                resolve(); // Ignorar tipos de archivo desconocidos
            }
        });
    });

    // 3. Esperar a que todos los recursos se descarguen
    await Promise.all(promesasDeCarga);
    console.log("Todos los recursos han sido precargados.");
}
    
}
