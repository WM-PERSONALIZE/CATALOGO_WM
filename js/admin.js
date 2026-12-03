
(() => {
    "use strict";

    const $ = seletor => document.querySelector(seletor);

    let categorias = [];
    let produtos = [];
    let arquivoImagem = null;
    let imagemAtual = null;

    const telaLogin = $("#tela-login");
    const painel = $("#painel-admin");
    const formulario = $("#formulario-produto");
    const areaUpload = $("#area-upload");
    const inputImagem = $("#imagem-produto");

    function escapar(valor = "") {
        return String(valor).replace(/[&<>"']/g, caractere => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[caractere]);
    }

    function mensagem(elemento, texto, erro = false) {
        elemento.textContent = texto;
        elemento.style.color = erro ? "#b51218" : "#198754";
    }

    // AUTENTICAÇÃO

    async function verificarAcesso() {
        try {
            const sessao = await WMDB.obterSessao();

            if (sessao) {
                mostrarPainel();
            } else {
                mostrarLogin();
            }
        } catch (erro) {
            console.error(erro);
            mostrarLogin();
        }
    }

    function mostrarLogin() {
        telaLogin.hidden = false;
        painel.hidden = true;
    }

    async function mostrarPainel() {
        telaLogin.hidden = true;
        painel.hidden = false;

        await carregarTudo();
    }

    $("#form-login").addEventListener("submit", async evento => {
        evento.preventDefault();

        const senha = $("#senha-admin").value;
        const botao = evento.submitter;
        const erro = $("#erro-login");

        botao.disabled = true;
        botao.textContent = "Verificando...";

        try {
            await WMDB.entrar(senha);
            $("#senha-admin").value = "";
            erro.textContent = "";
            await mostrarPainel();

        } catch (problema) {
            mensagem(erro, problema.message || "Não foi possível entrar.", true);
        } finally {
            botao.disabled = false;
            botao.textContent = "Entrar";
        }
    });

    $("#botao-sair").addEventListener("click", async () => {
        try {
            await WMDB.sair();
            mostrarLogin();
        } catch (erro) {
            alert("Não foi possível sair: " + WMDB.erroAmigavel(erro));
        }
    });

    // CARREGAMENTO

    async function carregarTudo() {
        try {
            [produtos, categorias] = await Promise.all([
                WMDB.listarProdutos(),
                WMDB.listarCategorias()
            ]);

            renderizarProdutos();
            renderizarCategorias();
            atualizarResumo();

        } catch (erro) {
            console.error(erro);
            alert("Erro ao carregar dados: " + WMDB.erroAmigavel(erro));
        }
    }

    function atualizarResumo() {
        $("#total-produtos").textContent = produtos.length;
        $("#total-categorias").textContent = categorias.length;
        $("#total-destaques").textContent =
            produtos.filter(p => p.destaque).length;
    }

    // FORMULÁRIO DE PRODUTOS

    function limparFormulario() {
        $("#form-produto").reset();
        $("#produto-id").value = "";

        arquivoImagem = null;
        imagemAtual = null;

        $("#preview-imagem").src = "";
        $("#preview-imagem").hidden = true;
        $("#texto-upload").hidden = false;

        $("#titulo-form-produto").textContent = "Adicionar produto";
        $("#mensagem-produto").textContent = "";

        renderizarSelectCategorias();
    }

    function abrirFormulario(produto = null) {
        limparFormulario();

        if (produto) {
            $("#titulo-form-produto").textContent = "Editar produto";

            $("#produto-id").value = produto.id;
            $("#nome-produto").value = produto.nome;
            $("#categoria-produto").value = produto.categoria_id;
            $("#descricao-produto").value = produto.descricao || "";
            $("#produto-destaque").checked = produto.destaque;

            imagemAtual = produto.imagem || null;

            if (produto.imagem_url) {
                mostrarPreview(produto.imagem_url);
            }
        }

        formulario.hidden = false;

        formulario.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    $("#novo-produto").addEventListener("click", () => {
        abrirFormulario();
    });

    $("#cancelar-produto").addEventListener("click", () => {
        formulario.hidden = true;
        limparFormulario();
    });

    function renderizarSelectCategorias() {
        const select = $("#categoria-produto");

        select.innerHTML = `
            <option value="">Selecione uma categoria</option>
        `;

        categorias.forEach(categoria => {
            const option = document.createElement("option");

            option.value = categoria.id;
            option.textContent = categoria.nome;

            select.appendChild(option);
        });
    }

    function mostrarPreview(url) {
        $("#preview-imagem").src = url;
        $("#preview-imagem").hidden = false;
        $("#texto-upload").hidden = true;
    }

    function selecionarImagem(arquivo) {
        if (!arquivo || !arquivo.type.startsWith("image/")) {
            alert("Selecione um arquivo de imagem válido.");
            return;
        }

        arquivoImagem = arquivo;

        const leitor = new FileReader();

        leitor.onload = evento => {
            mostrarPreview(evento.target.result);
        };

        leitor.readAsDataURL(arquivo);
    }

    // CLIQUE, ARRASTAR E COLAR IMAGENS

    areaUpload.addEventListener("click", evento => {
        if (evento.target === inputImagem) return;
        inputImagem.click();
    });

    inputImagem.addEventListener("change", () => {
        selecionarImagem(inputImagem.files[0]);
    });

    areaUpload.addEventListener("dragover", evento => {
        evento.preventDefault();
        areaUpload.classList.add("arrastando");
    });

    areaUpload.addEventListener("dragleave", () => {
        areaUpload.classList.remove("arrastando");
    });

    areaUpload.addEventListener("drop", evento => {
        evento.preventDefault();
        areaUpload.classList.remove("arrastando");

        const arquivo = [...evento.dataTransfer.files]
            .find(item => item.type.startsWith("image/"));

        if (arquivo) selecionarImagem(arquivo);
    });

    document.addEventListener("paste", evento => {
        if (formulario.hidden) return;

        const item = [...(evento.clipboardData?.items || [])]
            .find(item => item.type.startsWith("image/"));

        if (item) {
            const arquivo = item.getAsFile();
            if (arquivo) selecionarImagem(arquivo);
        }
    });

    // SALVAR PRODUTO

    $("#form-produto").addEventListener("submit", async evento => {
        evento.preventDefault();

        const botao = evento.submitter;
        const id = $("#produto-id").value;

        const nome = $("#nome-produto").value.trim();
        const categoriaId = $("#categoria-produto").value;
        const descricao = $("#descricao-produto").value.trim();
        const destaque = $("#produto-destaque").checked;

        if (!nome || !categoriaId) {
            alert("Preencha o nome e a categoria.");
            return;
        }

        if (!arquivoImagem && !imagemAtual) {
            alert("Selecione uma imagem para o produto.");
            return;
        }

        botao.disabled = true;
        botao.textContent = "Salvando...";

        let novaImagem = null;

        try {
            if (arquivoImagem) {
                novaImagem = await WMDB.enviarImagem(arquivoImagem);
            }

            const dados = {
                nome,
                categoria_id: categoriaId,
                descricao,
                destaque,
                imagem: novaImagem?.caminho || imagemAtual,
                imagem_url: novaImagem?.url ||
                    produtos.find(p => String(p.id) === String(id))?.imagem_url,
                ativo: true
            };

            await WMDB.salvarProduto(dados, id || null);

            if (novaImagem && imagemAtual && imagemAtual !== novaImagem.caminho) {
                await WMDB.excluirImagem(imagemAtual);
            }

            formulario.hidden = true;
            limparFormulario();

            await carregarTudo();

            alert(id ? "Produto atualizado!" : "Produto cadastrado!");

        } catch (erro) {
            console.error(erro);

            if (novaImagem) {
                await WMDB.excluirImagem(novaImagem.caminho);
            }

            alert("Não foi possível salvar: " + WMDB.erroAmigavel(erro));

        } finally {
            botao.disabled = false;
            botao.textContent = "Salvar produto";
        }
    });

    // LISTAGEM E EDIÇÃO

    function renderizarProdutos() {
        const area = $("#lista-admin-produtos");

        area.innerHTML = "";

        if (!produtos.length) {
            area.textContent = "Nenhum produto cadastrado.";
            return;
        }

        produtos.forEach(produto => {
            const categoria = categorias.find(
                item => String(item.id) === String(produto.categoria_id)
            );

            const item = document.createElement("div");
            item.className = "admin-produto";

            item.innerHTML = `
                <img src="${escapar(produto.imagem_url || "")}"
                     alt=""
                     onerror="this.style.opacity='.2'">

                <div class="admin-produto-info">
                    <strong>${escapar(produto.nome)}</strong>
                    <span>
                        ${escapar(categoria?.nome || "Sem categoria")}
                        ${produto.destaque ? " · DESTAQUE" : ""}
                    </span>
                </div>

                <div class="admin-acoes">
                    <button class="editar">Editar</button>
                    <button class="excluir">Excluir</button>
                </div>
            `;

            item.querySelector(".editar").addEventListener("click", () => {
                abrirFormulario(produto);
            });

            item.querySelector(".excluir").addEventListener("click", async () => {
                if (!confirm(`Deseja realmente excluir "${produto.nome}"?`)) {
                    return;
                }

                try {
                    await WMDB.excluirProduto(produto.id);
                    await carregarTudo();
                } catch (erro) {
                    alert("Erro ao excluir: " + WMDB.erroAmigavel(erro));
                }
            });

            area.appendChild(item);
        });
    }

    // CATEGORIAS

    function renderizarCategorias() {
        const area = $("#lista-admin-categorias");

        area.innerHTML = "";

        categorias.forEach(categoria => {
            const item = document.createElement("div");
            item.className = "categoria-admin";

            item.innerHTML = `
                <span>${escapar(categoria.nome)}</span>
                <button title="Excluir categoria" aria-label="Excluir">
                    &times;
                </button>
            `;

            item.querySelector("button").addEventListener("click", async () => {
                const possuiProdutos = produtos.some(
                    p => String(p.categoria_id) === String(categoria.id)
                );

                if (possuiProdutos) {
                    alert("Esta categoria possui produtos. Mova ou exclua esses produtos antes de remover a categoria.");
                    return;
                }

                if (!confirm(`Excluir a categoria "${categoria.nome}"?`)) {
                    return;
                }

                try {
                    await WMDB.excluirCategoria(categoria.id);
                    await carregarTudo();

                } catch (erro) {
                    alert("Erro ao excluir categoria: " + WMDB.erroAmigavel(erro));
                }
            });

            area.appendChild(item);
        });

        renderizarSelectCategorias();
    }

    $("#form-categoria").addEventListener("submit", async evento => {
        evento.preventDefault();

        const campo = $("#nova-categoria");
        const texto = campo.value.trim();

        if (!texto) return;

        try {
            await WMDB.salvarCategoria(texto);

            campo.value = "";
            $("#mensagem-categoria").textContent = "Categoria adicionada!";

            await carregarTudo();

        } catch (erro) {
            mensagem(
                $("#mensagem-categoria"),
                "Não foi possível adicionar: " + WMDB.erroAmigavel(erro),
                true
            );
        }
    });

    // INICIALIZAÇÃO

    document.addEventListener("DOMContentLoaded", () => {
        verificarAcesso();
    });

})();
