# Ajustes de navegação do Diário e Perfil

## Montagem de treinos — solicitação atual
- [x] Renomear Motor de cálculo para Montagem de dietas.
- [x] Adicionar Montagem de treinos e subabas Criação de treino, Fichas de treino e Biblioteca de exercícios.
- [x] Preparar ficha vazia editável com os campos do app de treino.
- [x] Adicionar geração por texto com IA e botão de informação.
- [x] Definir vínculo: usuário confirmou mesmas fichas e biblioteca nos dois aplicativos.
- [x] Conectar consultas de fichas/biblioteca e publicação à rota nutrition-training do Nimble.
- [ ] Validar com conta real de treinador e paciente. Bloqueio: sessão autenticada indisponível para teste automático.
- [ ] Nimble: tornar desativar+inserir atômico no save_sheet (hoje, se a inserção falhar, o paciente fica sem ficha ativa).
- [x] Testar criação e geração e verificar compilação: 9 testes passaram; geração real com prescrição fictícia retornou supino 3×8–10, puxada 3×10–12 e 20 minutos de esteira.

Validação autenticada indisponível: o Supabase é gerenciado pelo usuário e não permite emitir sessão autorizada de teste. Fichas e biblioteca ainda não consultam o Nimble; salvamento/publicação também permanecem bloqueados pelo contrato de gestão externo. Os rascunhos são temporários, com aviso explícito na tela.

## Solicitação atual
- [ ] Tutorial somente no primeiro acesso ou por botão. Bloqueio: WorkoutOnboarding pertence ao Nimble, disponível apenas para leitura neste chat.
- [ ] Tema exclusivo da ficha ao lado da ajuda, sem reiniciar treino. Bloqueio: controle interno do Nimble; não existe protocolo de mudança de tema sem recarregar a ficha.
- [x] Liberar receitas próprias para todos os pacientes e remover permissão do cadastro.
- [x] Igualar botões Nova opção e Refeição original.
- [x] Adaptar busca e lista de alimentos à área visível com teclado aberto.
- [x] Executar testes e verificar os resultados.

Validação atual: 15 testes passaram; regras de autoria confirmadas no banco e compilação sem erros. Cadastro e uso reais de receitas não verificados: sessão autenticada indisponível. Teclado físico de celular não verificado.

- [x] Remover setas superiores e o título Calorias do cartão de macros.
- [x] Separar a data principal da data independente do Histórico.
- [x] Avisar quando o treino estiver sendo registrado em outro dia.
- [x] Posicionar bolinhas após o calendário em Notas e após Meta de peso em Peso.
- [x] Ordenar Perfil: Progressão, Avaliação física e Financeiro.
- [x] Testar as regras alteradas e verificar a compilação.
- [ ] Nimble: ler o parâmetro `date` enviado pela Nutrição ao abrir a ficha. Bloqueio: projeto separado, não editável neste chat.

Validação: 225 testes passaram. A sessão autenticada real não está disponível para automação neste projeto.

# Histórico de treinos do Diário

- [x] Editar data/hora, duração, cargas, repetições, cardio e observações do paciente.
- [x] Exibir gasto calórico por modalidade e total na mesma linha.
- [x] Tornar as setas de navegação entre meses visíveis no calendário.
- [x] Testar agrupamento, edição de séries e cálculo principal + cardio.

Validação: 223 testes passaram, incluindo a janela de edição e a inclusão de cardio. A sessão autenticada real não pôde ser automatizada porque o Supabase é gerenciado pelo usuário.

# Retomada da ficha de treino

- [x] Manter a tela acesa quando o navegador permitir e liberar ao fechar.
- [x] Renovar o acesso após suspensão, com testes de retomada e cancelamento.

Validação: 11 testes passaram. A sessão real da ficha não pôde ser testada: este projeto não permite emitir sessão autorizada de teste; a retomada em aparelho físico permanece não verificada.

# Abertura direta da ficha de treino

- [x] Abrir a ficha pelo toque no atalho Treinos, sem abrir por deslize ou pelos pontos.
- [x] Preservar Voltar e permitir reabrir pelo mesmo atalho.
- [x] Validar com testes de interação e retomada (13 testes passaram).

Validação autenticada: indisponível neste projeto; não foi possível verificar Diário → Treinos → ficha com sessão real.

# Opções de refeição do paciente

- [x] Iniciar opção vazia e abrir seleção de alimentos com quantidades/macros.
- [x] Nomear e salvar para reutilização, preservando o limite atual de opções.
- [x] Remover Sugestões dos pacientes dos lanches profissionais.
- [x] Executar testes de criação, seleção de quantidade e reutilização em outro dia (45 testes passaram).

Validação autenticada: indisponível porque o Supabase deste projeto não permite emitir uma sessão de teste; o fluxo com login real não foi verificado. Nome limitado a 60 caracteres, preservado o limite atual de três opções por refeição.
