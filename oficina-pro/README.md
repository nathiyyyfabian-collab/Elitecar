# Elite Car — Sistema de Gestão de Oficina (Auto Elétrica e Martelinho de Ouro)

Aplicação web offline: funciona abrindo o arquivo `index.html` no Google Chrome ou Microsoft Edge, sem instalar servidor nem dependências.

## Arquivos (mantenha todos na mesma pasta)
- `index.html` — tela principal
- `styles.css` — visual (tema vermelho e preto)
- `app.js` — lógica do sistema
- `pdf-generator.js` — geração dos PDFs
- `logo-data.js` — logo da Elite Car embutida (tela e PDF)
- `favicon.png` — ícone da aba do navegador

## Como usar
1. Abra o `index.html` no Chrome ou Edge.
2. Os dados são salvos automaticamente neste navegador (`localStorage`).
3. **Faça backup toda semana** em *Configurações & Backup*. Se o histórico do navegador for limpo, os dados somem. O sistema avisa no Dashboard quando o último backup tem 7 dias ou mais.

## Modo Empresa e PIN
- Campos restritos à empresa: valor das peças (custo), outros custos, lucro, margem, observações internas, PDF da Equipe e **backup/restauração**.
- **Primeiro acesso:** o PIN inicial é `1234`. Ao desbloquear pela primeira vez, o sistema pede para você definir um PIN próprio (4 a 12 dígitos, sem sequências óbvias).
- O PIN é guardado com hash e sal (não fica legível no navegador).
- 5 tentativas erradas bloqueiam a digitação por um tempo (cresce a cada nova rodada de erros).
- O Modo Empresa se bloqueia sozinho após 5 minutos sem uso.
- Para trocar o PIN: *Configurações & Backup → Alterar PIN* (pede o PIN atual).
- Limite importante: tudo roda no próprio navegador. O PIN protege contra olhares e uso casual no balcão, mas não contra alguém técnico com acesso ao computador. Para segurança total, use um usuário do Windows protegido por senha.

## Funcionalidades principais
- **Dashboard & Hub do Cliente**: KPIs, busca global e hub por cliente.
- **Clientes & Veículos** com vínculo automático.
- **Agenda** com mecânico responsável e botão **Chegou (Pátio)**.
- **Pátio & Permanência**: horário de chegada, cronômetro ao vivo e previsão de entrega com alerta de atraso.
- **Orçamentos e Ordens de Serviço**, com modelos de orçamento criados por você.
- **Equipe**: quantidade de mecânicos dinâmica. Ao remover um mecânico, os registros dele são transferidos para outro.
- **PDF Cliente** (sem custos/lucro) e **PDF Equipe** (restrito), com a logo no cabeçalho. Download direto ou impressão pelo navegador.
- **Backup/Restauração em `.json`**. Antes de restaurar um backup ou a demonstração, uma cópia dos dados atuais é guardada no navegador.
