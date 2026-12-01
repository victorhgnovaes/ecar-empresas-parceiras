# ECAR Frotas | Empresas Parceiras

Catálogo Chevrolet e Volkswagen com 19 famílias e 102 versões, configurador de pinturas e pacotes e solicitação de proposta pelo WhatsApp do Emerson ECAR.

Site: https://victorhgnovaes.github.io/ecar-empresas-parceiras/

Em 01/12/2026, 47 preços públicos Volkswagen foram conferidos diretamente no configurador oficial, incluindo as 28 versões MY2027 cadastradas e 19 MY2026. Os 15 MY2026 não disponíveis na consulta oficial conservam os preços e as referências anteriores, de outubro/2026. Os descontos Volkswagen MY2027 dos códigos presentes na circular 077/26 foram atualizados para dezembro/2026: FAIXA II (coluna H) + 3 pontos percentuais sobre o total configurado. Confirme preços, elegibilidade, disponibilidade e prazo com o Emerson ECAR, (11) 98926-6321. Na Volkswagen, os valores cadastrados são aplicados até a próxima atualização manual, sem bloqueios por data ou flags de revisão. Uma condição expressamente indisponível (`n/d`) permanece sob consulta. Pinturas e pacotes marcados para revisão continuam incluídos nos cálculos. As verificações de vigência e conciliação da Chevrolet permanecem próprias. Ilustrações temporárias e fichas técnicas incompletas são identificadas na interface.

### Atualização comercial Volkswagen

`python scripts/import/update_volkswagen_discounts.py --source "caminho/arquivo.xlsx"` extrai os 29 modelcodes de `MY 2027`, confere a coluna H e a vigência e grava a campanha normalizada em `src/data/commercial/volkswagen-2026-12.json`. Sem `--source`, reaplica a campanha gravada. A associação exige modelcode e ano-modelo: 27 versões MY2027 correspondentes, incluindo T-Cross Sense com FAIXA II indisponível. Taos MY2027 não está cadastrado; as condições não foram transferidas aos MY2026.

`python scripts/import/update_volkswagen_public_prices.py` aplica o snapshot oficial `src/data/commercial/volkswagen-public-prices-2026-12.json`. A fonte de cada preço inclui a URL pública da API usada pelo configurador, o campo exato, a data de consulta e o SHA-256 da resposta. Usa o preço do modelo separado da pintura e dos opcionais padrão; o protetor YI3 da Amarok, incluído na chave oficial do modelo, fica sem cobrança adicional. Preços públicos corrigidos: Nivus Comfortline MY2027 R$ 148.290 e Highline MY2027 R$ 153.290. A consulta também confirma preços de 244 pinturas e 42 pacotes; itens sem preço oficial recuperável mantêm sua fonte anterior. Chevrolet, equipamentos, imagens e regras dos MY2026 não foram alterados. `npm run import:data` reaplica os snapshots de descontos e preços após importar o catálogo, sem buscar dados externos no build.

## Desenvolvimento

Node.js 24 e npm:

```sh
npm ci
npm run dev
```

## Verificação

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Os testes E2E usam Playwright. Neste computador, defina PLAYWRIGHT_CHANNEL=msedge. Em outro ambiente, instale o Chromium com npx playwright install chromium.

## Publicação

### Vercel

Projeto: https://ecar-empresas-parceiras-hotsite.vercel.app/

Importe este repositório com **Root Directory** na raiz (campo vazio ou `.`), branch de produção `main` e Node.js **24.x**. O arquivo `vercel.json` fixa o preset **Next.js**, instalação `npm ci`, build `npm run build` e saída `.next`. Não use `public` nem `out` como saída da Vercel. O site não exige variáveis secretas nem reimportação de dados durante o build.

As configurações de GitHub Pages ficam restritas ao workflow abaixo. Na Vercel, `VERCEL=1` mantém as rotas e os assets na raiz, mesmo se `GITHUB_PAGES` ou `NEXT_PUBLIC_BASE_PATH` antigos estiverem cadastrados. Depois do push, confira o deployment do commit novo e o domínio de produção, não apenas o status “Ready”.

### GitHub Pages

O workflow .github/workflows/deploy-pages.yml verifica os testes e gera a exportação estática, publicada no GitHub Pages após cada push na branch main. A configuração GITHUB_PAGES=true e NEXT_PUBLIC_BASE_PATH=/ecar-empresas-parceiras é definida no workflow. Sem essas variáveis o projeto mantém o servidor Next.js padrão.

Para verificar a exportação, após gerar o build com essas variáveis, execute npx playwright test --config playwright.pages.config.ts. Também é possível verificar o site publicado definindo ECAR_PUBLIC_URL com o endereço acima.

Documentos comerciais, auditorias, arquivos de trabalho e credenciais ficam fora do repositório. O site usa apenas os dados normalizados e os assets de public. Não exige banco de dados, login nem variáveis secretas. Os dados do formulário ficam no navegador e só entram na mensagem quando o visitante solicita; o envio pelo WhatsApp depende da ação do visitante.
