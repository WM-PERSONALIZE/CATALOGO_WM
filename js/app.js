(() => {
    "use strict";

    const $ = (seletor) => document.querySelector(seletor);

    let produtos = [];
    let categorias = [];
    let categoriaAtual = "todas";
    let ultimoFoco = null;

    function escapar(valor = "") {
        return String(valor).replace(/[&<>"']/g, c => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
        })[c]);
    }

    // WhatsApp: somente a mensagem de interesse e o nome do produto.
    function urlWhatsApp(produto) {
        const mensagem = `Olá! Tenho interesse no produto "${produto.nome}". Gostaria de mais informações.`;

        return `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(mensagem)}`;
    }

    function nomeCategoria(produto) {
        const categoria = categorias.find(c => String(c.id) === String(produto.categoria_id));
        return categoria?.nome || "Personalizados";
    }

    function configurarContatos() {
        const whatsapp = `https://wa.me/${CONFIG.whatsapp}`;

        $("#social-whatsapp").href = whatsapp;
        $("#whatsapp-flutuante").href = whatsapp;
        $("#rodape-whatsapp").href = whatsapp;
        $("#social-instagram").href = CONFIG.instagram;
        $("#rodape-instagram").href = CONFIG.instagram;
        $("#ano-atual").textContent = new Date().getFullYear();
    }

    // ---------- CARREGAMENTO ----------

    async function carregarDados() {
        try {
            [produtos, categorias] = await Promise.all([
                WMDB.listarProdutos(),
                WMDB.listarCategorias()
            ]);

            renderizarCategorias();
            renderizarProdutos();

        } catch (erro) {
            console.error(erro);

            const categoriasArea = $("#categorias .carregando-categorias");
            if (categoriasArea) categoriasArea.remove();

            $("#produtos").innerHTML = `
                <div class="mensagem-carregamento mensagem-erro">
                    Não foi possível carregar o catálogo.
                    <small>${escapar(WMDB.erroAmigavel(erro))}</small>
                </div>`;

            $("#contador-produtos").textContent = "Erro ao carregar";
        }
    }

    // ---------- CATEGORIAS ----------

    function renderizarCategorias() {
        const area = $("#categorias");

        area.innerHTML = '<button type="button" class="categoria-filtro ativo" data-categoria="todas">Todas</button>';

        categorias.forEach(categoria => {
            const botao = document.createElement("button");
            botao.type = "button";
            botao.className = "categoria-filtro";
            botao.dataset.categoria = categoria.id;
            botao.textContent = categoria.nome;
            area.appendChild(botao);
        });

        area.addEventListener("click", evento => {
            const botao = evento.target.closest(".categoria-filtro");
            if (!botao) return;

            categoriaAtual = botao.dataset.categoria;

            area.querySelectorAll(".categoria-filtro").forEach(item => {
                item.classList.toggle("ativo", item === botao);
            });

            botao.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
            renderizarProdutos();
        });
    }

    // ---------- CARDS ----------

    function criarCard(produto) {
        const card = document.createElement("article");
        card.className = "produto-card";
        card.dataset.produtoId = produto.id;

        card.innerHTML = `
            <div class="produto-imagem">
                ${produto.destaque ? '<span class="produto-badge">Destaque</span>' : ""}
                <img src="${escapar(produto.imagem_url || "")}"
                     alt="${escapar(produto.nome)}"
                     loading="lazy">
            </div>

            <div class="produto-info">
                <span class="produto-categoria">${escapar(nomeCategoria(produto))}</span>
                <h3 class="produto-nome">${escapar(produto.nome)}</h3>
                <button type="button" class="botao botao-primario botao-produto">
                    Mais informações
                </button>
            </div>
        `;

        const imagem = card.querySelector("img");

        function semImagem() {
            imagem.style.display = "none";

            const container = card.querySelector(".produto-imagem");
            if (!container.querySelector(".placeholder-imagem")) {
                const aviso = document.createElement("div");
                aviso.className = "placeholder-imagem";
                aviso.innerHTML = "<span>Imagem indisponível</span>";
                container.appendChild(aviso);
            }
        }

        imagem.addEventListener("error", semImagem);
        if (!produto.imagem_url) semImagem();

        // O card inteiro abre o modal, como no site oficial
        card.addEventListener("click", () => abrirModal(produto));

        return card;
    }

    function renderizarProdutos() {
        const area = $("#produtos");
        const vazio = $("#mensagem-vazia");

        const filtrados = produtos
            .filter(p => p.ativo !== false &&
                (categoriaAtual === "todas" || String(p.categoria_id) === String(categoriaAtual)))
            .sort((a, b) => Number(b.destaque) - Number(a.destaque));

        $("#contador-produtos").textContent =
            `${filtrados.length} ${filtrados.length === 1 ? "produto" : "produtos"}`;

        area.innerHTML = "";
        area.hidden = filtrados.length === 0;
        vazio.hidden = filtrados.length > 0;

        filtrados.forEach(produto => area.appendChild(criarCard(produto)));
    }

    // ---------- MODAL ----------

    function abrirModal(produto) {
        const imagem = $("#modal-imagem");

        imagem.style.display = "";
        imagem.onerror = () => { imagem.style.display = "none"; };
        imagem.src = produto.imagem_url || "";
        imagem.alt = produto.nome;

        $("#modal-nome").textContent = produto.nome;
        $("#modal-categoria").textContent = nomeCategoria(produto);
        $("#modal-descricao").textContent =
            produto.descricao || "Entre em contato para saber mais sobre este produto.";
        $("#modal-whatsapp").href = urlWhatsApp(produto);

        const modal = $("#modal-produto");
        ultimoFoco = document.activeElement;

        modal.classList.add("ativo");
        modal.setAttribute("aria-hidden", "false");
        document.body.classList.add("modal-aberto");

        modal.querySelector(".modal-fechar").focus({ preventScroll: true });
    }

    function fecharModal() {
        const modal = $("#modal-produto");

        modal.classList.remove("ativo");
        modal.setAttribute("aria-hidden", "true");
        document.body.classList.remove("modal-aberto");

        if (ultimoFoco) ultimoFoco.focus({ preventScroll: true });
    }

    function configurarModal() {
        const modal = $("#modal-produto");

        // fecha no X e ao clicar fora da caixa
        modal.addEventListener("click", evento => {
            if (evento.target === modal || evento.target.closest("[data-fechar-modal]")) {
                fecharModal();
            }
        });

        document.addEventListener("keydown", evento => {
            if (evento.key === "Escape" && modal.classList.contains("ativo")) fecharModal();
        });
    }

    function configurarWhatsappFlutuante() {
        const botao = $("#whatsapp-flutuante");
        const topo = $(".catalogo-topo");

        if (!botao || !topo) return;

        const observador = new IntersectionObserver(([entrada]) => {
            botao.classList.toggle("visivel", !entrada.isIntersecting);
        }, { threshold: 0 });

        observador.observe(topo);
    }

    document.addEventListener("DOMContentLoaded", () => {
        configurarContatos();
        configurarModal();
        configurarWhatsappFlutuante();
        carregarDados();
    });

})();
