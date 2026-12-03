
(() => {
    "use strict";

    if (!window.supabase || !window.CONFIG) {
        console.error("Supabase ou configurações não carregados.");
        return;
    }

    const client = window.supabase.createClient(
        CONFIG.supabase.url,
        CONFIG.supabase.anonKey,
        {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            }
        }
    );


    // Traduz os erros do Supabase para mensagens que dizem o que fazer.
    function erroAmigavel(erro) {
        const texto = String(erro?.message || erro || "");
        const t = texto.toLowerCase();

        if (t.includes("invalid login credentials"))
            return "Senha incorreta, ou o usuário " + CONFIG.emailAdmin + " ainda não foi criado em Supabase → Authentication → Users.";
        if (t.includes("email not confirmed"))
            return "O e-mail do administrador não está confirmado. No Supabase, abra o usuário e use “Confirm email” (ou recrie com “Auto Confirm User”).";
        if (t.includes("failed to fetch") || t.includes("networkerror") || t.includes("load failed"))
            return "Sem conexão com o Supabase. Verifique a internet e a URL em js/config.js.";
        if (t.includes("invalid api key") || t.includes("apikey"))
            return "A chave (anonKey) do Supabase em js/config.js está inválida.";
        if (t.includes("could not find the table") || t.includes("does not exist") || erro?.code === "PGRST205" || erro?.code === "42P01")
            return "As tabelas ainda não existem no Supabase. Rode o arquivo setup-supabase.sql no SQL Editor.";
        if (t.includes("row-level security") || t.includes("permission denied") || erro?.code === "42501")
            return "Sem permissão. Confirme que está logado como " + CONFIG.emailAdmin + " e que o setup-supabase.sql foi executado por completo.";
        if (t.includes("bucket not found"))
            return "O bucket de imagens “" + CONFIG.bucketProdutos + "” não existe. Rode o setup-supabase.sql.";
        return texto || "Erro desconhecido.";
    }

    window.WMDB = {

        client,
        erroAmigavel,

        // PRODUTOS

        async listarProdutos() {
            const { data, error } = await client
                .from(CONFIG.tabelaProdutos)
                .select("*")
                .order("created_at", { ascending: false });

            if (error) throw error;
            return data || [];
        },

        async salvarProduto(produto, id = null) {
            let resposta;

            if (id) {
                resposta = await client
                    .from(CONFIG.tabelaProdutos)
                    .update(produto)
                    .eq("id", id)
                    .select()
                    .single();
            } else {
                resposta = await client
                    .from(CONFIG.tabelaProdutos)
                    .insert(produto)
                    .select()
                    .single();
            }

            if (resposta.error) throw resposta.error;
            return resposta.data;
        },

        async excluirProduto(id) {
            const { data: produto, error: erroBusca } = await client
                .from(CONFIG.tabelaProdutos)
                .select("imagem")
                .eq("id", id)
                .single();

            if (erroBusca) throw erroBusca;

            const { error } = await client
                .from(CONFIG.tabelaProdutos)
                .delete()
                .eq("id", id);

            if (error) throw error;

            if (produto?.imagem) {
                await this.excluirImagem(produto.imagem);
            }
        },

        // CATEGORIAS

        async listarCategorias() {
            const { data, error } = await client
                .from(CONFIG.tabelaCategorias)
                .select("*")
                .order("nome");

            if (error) throw error;
            return data || [];
        },

        async salvarCategoria(nome) {
            const slug = nome
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .toLowerCase()
                .trim()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-|-$/g, "");

            const { data, error } = await client
                .from(CONFIG.tabelaCategorias)
                .insert({ nome, slug })
                .select()
                .single();

            if (error) throw error;
            return data;
        },

        async excluirCategoria(id) {
            const { error } = await client
                .from(CONFIG.tabelaCategorias)
                .delete()
                .eq("id", id);

            if (error) throw error;
        },

        // IMAGENS

        async enviarImagem(arquivo) {
            if (!arquivo || !arquivo.type.startsWith("image/")) {
                throw new Error("Selecione uma imagem válida.");
            }

            const extensao = arquivo.name?.split(".").pop() || "jpg";

            const nomeArquivo =
                `${crypto.randomUUID()}.${extensao}`;

            const { data, error } = await client.storage
                .from(CONFIG.bucketProdutos)
                .upload(nomeArquivo, arquivo, {
                    cacheControl: "3600",
                    upsert: false
                });

            if (error) throw error;

            const { data: url } = client.storage
                .from(CONFIG.bucketProdutos)
                .getPublicUrl(data.path);

            return {
                caminho: data.path,
                url: url.publicUrl
            };
        },

        async excluirImagem(caminho) {
            const { error } = await client.storage
                .from(CONFIG.bucketProdutos)
                .remove([caminho]);

            if (error) {
                console.warn("Não foi possível excluir a imagem:", error);
            }
        },

        // AUTENTICAÇÃO

        async entrar(senha) {
            const { data, error } = await client.auth.signInWithPassword({
                email: CONFIG.emailAdmin,
                password: senha
            });

            if (error) throw new Error(erroAmigavel(error));

            if (data.user.email !== CONFIG.emailAdmin) {
                await client.auth.signOut();
                throw new Error("Usuário não autorizado.");
            }

            return data;
        },

        async sair() {
            const { error } = await client.auth.signOut();
            if (error) throw error;
        },

        async obterSessao() {
            const { data, error } = await client.auth.getSession();

            if (error) throw error;

            const sessao = data.session;

            if (
                sessao &&
                sessao.user.email !== CONFIG.emailAdmin
            ) {
                await client.auth.signOut();
                return null;
            }

            return sessao;
        }

    };

})();
