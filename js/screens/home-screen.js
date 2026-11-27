export function mount(container, { navigate }) {
    container.innerHTML = `
        <main class="screen-container home-screen">
            <section class="home-hero">
                <h1 class="home-title">EL IMPOSTOR</h1>
                <p class="home-subtitle">
                    Juego presencial de deducción social para encontrar quién miente en la ronda.
                </p>

                <div class="home-actions">
                    <button type="button" class="btn-app btn-accent-red" data-action="new-game">
                        Nueva partida
                    </button>
                    <button type="button" class="btn-app btn-accent-cyan" data-action="words">
                        Banco de palabras
                    </button>
                </div>
            </section>

            <section class="home-rules-grid" aria-label="Cómo se juega">
                <article class="app-card home-rule-card">
                    <div class="home-rule-icon">👥</div>
                    <h2 class="home-rule-title">3 a 20 jugadores</h2>
                    <p class="home-rule-text">
                        Elegí cuántos impostores juegan según el tamaño del grupo.
                    </p>
                </article>

                <article class="app-card home-rule-card">
                    <div class="home-rule-icon">🎭</div>
                    <h2 class="home-rule-title">Pistas y engaño</h2>
                    <p class="home-rule-text">
                        Los inocentes reciben la palabra secreta. Los impostores tienen que disimular.
                    </p>
                </article>

                <article class="app-card home-rule-card">
                    <div class="home-rule-icon">📱</div>
                    <h2 class="home-rule-title">Un solo celular</h2>
                    <p class="home-rule-text">
                        Pasá el teléfono de mano en mano con revelación privada anti-espías.
                    </p>
                </article>
            </section>

            <footer class="home-footer">
                El Impostor v4.0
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
