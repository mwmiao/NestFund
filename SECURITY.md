# Segurança da NestFund

A NestFund é uma app **pessoal e self-hosted**, sem contas de utilizador. Por defeito não pede palavra-passe: protege-a ao nível da rede (Cloudflare Access / VPN) ou com a autenticação básica integrada.

## Como a NestFund te protege

| Área | O que faz |
|---|---|
| **Chave da API do Trading 212** | Guardada cifrada (AES-256-GCM, IV aleatório, deteção de adulteração). A chave de cifra vem de `NESTFUND_SECRET` ou de `secret.key` (modo 0600) no volume. A UI só vê os últimos 4 caracteres. Nunca vai em exportações, backups JSON, logs nem respostas. |
| **Trading 212 só de leitura** | Lista fixa de 3 endpoints `GET`; qualquer outro caminho é bloqueado antes de haver rede. Redirecionamentos são tratados como falha, para a chave só chegar ao anfitrião da Trading 212. |
| **Falhas da API** | Uma falha só atualiza o estado da ligação; saldos, histórico e dados manuais não são tocados. Há bloqueio contra sincronizações em simultâneo e sem tentativas automáticas após chave inválida. |
| **Autenticação (opcional)** | `BASIC_AUTH_USER` / `BASIC_AUTH_PASSWORD`. Comparação em tempo constante e bloqueio temporário (429) após 10 tentativas falhadas no mesmo conjunto de clientes em 10 minutos. Os cabeçalhos de endereço (`CF-Connecting-IP`, `X-Forwarded-For`) só são usados se definires `TRUST_PROXY=1`. |
| **CSRF** | As Server Actions do Next.js recusam pedidos cujo `Origin` não corresponde ao anfitrião. Nenhum `GET` altera dados. |
| **XSS** | React escapa todo o conteúdo; não há `dangerouslySetInnerHTML`. CSP restritiva (`default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`), `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`. |
| **Injeção SQL** | Todas as consultas usam parâmetros; os poucos nomes de coluna dinâmicos vêm de listas fixas. |
| **Injeção em CSV/Excel** | Todas as células exportadas que começam por `= + - @` levam um apóstrofo. |
| **Validação** | Valores monetários (até 1 000 000 000 €, sem `Infinity`/NaN/expoentes), datas ISO, meses, IDs inteiros positivos, enumerações, categorias que existem, texto com limite de tamanho. |
| **Redirecionamentos** | Só caminhos locais (rejeita `//`, `\`, URLs absolutas e caracteres de controlo). |
| **Anexos** | Só imagens e PDF (tipo **e** extensão), máx. 10 MB, nome saneado; ao servir: lista de extensões, nome estrito e CSP `sandbox`. |
| **Limites de pedidos** | Exportações, descarga de backups, criar backup, importar, ligar Trading 212 e repor dados. |
| **Logs** | Só tipo de erro e mensagem truncada e com segredos mascarados; nunca stacks, corpos de pedidos ou cabeçalhos. |
| **Ações destrutivas** | Apagar transações, categorias, objetivos, linhas de orçamento, saldos, regras, desligar o Trading 212 e repor dados pedem confirmação. Antes de repor, importar ou aplicar uma regra a transações antigas é guardada uma cópia da base de dados. |
| **Backups** | Pasta `0700` e ficheiros `0600`; a pasta `…-uploads` com os recibos de cada backup também é `0700`. Só os `.json` (sem segredos) podem ser descarregados pela web; as cópias `.db` ficam no volume. As cópias de segurança antigas em `/data/backups/` (e as respetivas pastas de recibos) são limpas automaticamente: guardam-se sempre as 10 mais recentes de cada tipo e nunca se apaga nada com menos de 30 dias. |

## Limitações conhecidas

- **Sem palavra-passe por defeito.** Quem alcançar o endereço vê tudo. A página *Definições* avisa quando a autenticação básica não está ativa.
- A CSP precisa de `'unsafe-inline'` para scripts e estilos (exigência do Next.js sem nonces).
- Os limites de pedidos são em memória, por processo, e reiniciam com o servidor. Por defeito todos os clientes contam como um só (os cabeçalhos de endereço podem ser forjados): um atacante pode bloquear temporariamente o início de sessão, mas nunca ultrapassar o limite. Se usas Cloudflare Tunnel ou um proxy que define esses cabeçalhos, define `TRUST_PROXY=1` para limitar por endereço.
- `secret.key` e a base de dados estão no mesmo volume: protege contra fugas da base ou de um backup JSON, não contra quem tem o volume inteiro. Define `NESTFUND_SECRET` para separar a chave.
- O Next.js 15 fixa o PostCSS 8.4.31, que tem avisos de segurança. O `overrides` do `package.json` obriga-o a usar o PostCSS do projeto (8.5.23 ou superior); não o retires enquanto o Next fixar uma versão vulnerável. Para recalcular o `package-lock.json` usa npm 8.3 ou superior, porque versões anteriores ignoram `overrides`.

## Reportar um problema

Abre uma *issue* privada no repositório ou contacta o autor. Não incluas chaves de API nem dados pessoais.
