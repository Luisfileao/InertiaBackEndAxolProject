type Campo = [string, string, string?]
const local: Campo[] = [['latitude','Latitude','decimal'], ['longitude','Longitude','decimal']]
const base: Campo[] = [
  ['numero_serie','Número de série'], ['fabricante','Fabricante'],
  ['ano_fabricacao','Ano de fabricação','number'], ['ativo','Ativo','checkbox'],
]
const componente: Campo[] = [
  ['id_equipamento','Transformador','equipamento'], ['tipo','Tipo de componente','tipo'],
  ...base, ['modelo','Modelo'], ['filtro','Filtro'],
]
export const cadastros: Record<string, { titulo:string, campos:Campo[], colunas:string[] }> = {
  empresas: { titulo:'Minha empresa', campos:[['nome','Nome'],['codigo','Código'],['descricao','Descrição']], colunas:['nome','codigo'] },
  contratos: { titulo:'Contratos', campos:[['data_inicio','Início','date'],['data_fim','Término','date'],['limite_equipamentos','Limite de equipamentos','number']], colunas:['data_inicio','data_fim','limite_equipamentos'] },
  subestacoes: { titulo:'Cadastro de subestações', campos:[['nome','Nome'],['referencia','Referência'],...local], colunas:['nome','referencia','latitude','longitude'] },
  transformadores: {
    titulo:'Cadastro de transformadores',
    campos:[
      ['id_subestacao','Subestação','subestacao'], ['sigla_equipamento','Sigla'], ['tag','Tag'], ['unidade','Unidade'], ...base,
      ['potencia_mva','Potência (MVA)','decimal'], ['tensao_primaria_kv','Tensão primária (kV)','decimal'],
      ['tensao_secundaria_kv','Tensão secundária (kV)','decimal'], ['tensao_maior_kv','Maior tensão (kV)','decimal'],
      ['volume','Volume (L)','decimal'], ['oleo_fluido','Fluido isolante'], ['refrigeracao','Refrigeração'],
      ['carregamento','Carregamento','decimal'], ['selado','Selado','boolean'], ['operando','Em operação','boolean'], ...local,
    ],
    colunas:['numero_serie','tag','sigla_equipamento','fabricante','ativo'],
  },
  componentes: { titulo:'Componentes', campos:componente, colunas:['equipamento','tipo','numero_serie','ativo'] },
  comutador: { titulo:'Comutadores', campos:componente, colunas:['equipamento','numero_serie','modelo','filtro','ativo'] },
  'tr-reserva': {
    titulo:'Transformadores de reserva',
    campos:[['id_equipamento_principal','Principal','equipamento'],['id_equipamento_reserva','Reserva','equipamento'],['prioridade','Prioridade','number']],
    colunas:['principal','reserva','prioridade'],
  },
}
