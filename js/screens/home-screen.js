import { ICONS } from './ui-helpers.js';

export function mount(container, { navigate }) {
    container.innerHTML = `
        <main class="screen-container home-screen">
            <section class="home-hero">
                <div class="home-emblem">${ICONS.brandMark}</div>
                <span class="mono-tag home-kicker">Edición local · v4.2</span>
                <h1 class="home-title">EL <span class="home-title-accent">IMPOSTOR</span></h1>
                <div class="home-rule-line" aria-hidden="true"></div>
                <p class="home-subtitle">
                    Deducción social en la misma mesa. Descubrí quién finge conocer la palabra secreta antes de que sea tarde.
                </p>

                <div class="home-actions stagger-item" style="--delay: 80ms;">
                    <button type="button" class="btn-app btn-primary-brand" data-action="new-game">
                        <span>Nueva partida</span>
                        ${ICONS.arrowRight}
                    </button>
                    <button type="button" class="btn-app btn-accent-cyan" data-action="words">
                        ${ICONS.layers}
                        <span>Banco de palabras</span>
                    </button>
                </div>
            </section>

            <section class="home-pillars" aria-label="Cómo se juega">
                <article class="app-card home-pillar stagger-item" style="--delay: 120ms;">
                    <div class="home-pillar-head">
                        <span class="mono-tag">01 · Mesa</span>
                        ${ICONS.users}
                    </div>
                    <h2 class="home-pillar-title">3 a 20 jugadores</h2>
                    <p class="home-pillar-text">
                        Ajustá la cantidad de impostores según el tamaño del grupo sin desbalancear la ronda.
                    </p>
                </article>

                <article class="app-card home-pillar stagger-item" style="--delay: 180ms;">
                    <div class="home-pillar-head">
                        <span class="mono-tag">02 · Privacidad</span>
                        ${ICONS.lock}
                    </div>
                    <h2 class="home-pillar-title">Deslizá y bloqueá</h2>
                    <p class="home-pillar-text">
                        Cada jugador desliza su carta para ver su rol. Al soltar se oculta y queda bloqueada.
                    </p>
                </article>

                <article class="app-card home-pillar stagger-item" style="--delay: 240ms;">
                    <div class="home-pillar-head">
                        <span class="mono-tag">03 · Deducción</span>
                        ${ICONS.spark}
                    </div>
                    <h2 class="home-pillar-title">Pistas medidas</h2>
                    <p class="home-pillar-text">
                        Decí una pista precisa para demostrar inocencia sin regalarle la palabra al impostor.
                    </p>
                </article>
            </section>

            <footer class="home-footer">
                <span class="mono-tag">Un dispositivo · Paso a paso</span>
            </footer>
        </main>
    `;

    const btnNewGame = container.querySelector('[data-action="new-game"]');
    const btnWords = container.querySelector('[data-action="words"]');

    const onNewGame = () => navigate('config');
    const onWords = () => navigate('words');

    btnNewGame?.addEventListener('click', onNewGame);
    btnWords?.addEventListener('click', onWords);

    return () => {
        btnNewGame?.removeEventListener('click', onNewGame);
        btnWords?.removeEventListener('click', onWords);
    };
}
