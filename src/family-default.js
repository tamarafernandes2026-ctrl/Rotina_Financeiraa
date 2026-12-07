import { norm } from './util.js';
const compact = s => norm(s).replace(/[^a-z0-9]/g, '');
export const DEFAULT_LIMIT = 80000;
const COLORS = ['#c2557a', '#2f7fb5', '#6a5acd', '#d9a406', '#0d9488', '#e07a2f', '#64748b', '#b04fc0'];
const mk = (name, color, fixed = []) => ({ id: 'm-' + compact(name), name, limit: DEFAULT_LIMIT, color, fixed: fixed.map(([n, keys]) => ({ id: 'f-' + compact(n), name: n, amount: 0, keys })) });

export function defaultFamily() {
  const members = [mk('Tatiane', COLORS[0], [['Apple', 'apple']]), mk('Tamara', COLORS[1], [['Pet Love', 'petlove,pet love']]), mk('Damaris', COLORS[2], [['Total Pass', 'totalpass,total pass']]), mk('Marilza', COLORS[3]), mk('Levico', COLORS[4])];
  return { members, rules: [], thresholds: [70, 90], defaultLimit: DEFAULT_LIMIT, limitIncludesShared: false, audit: [], cats: defaultFamCats(), sharedParticipants: members.slice(0, 4).map(m => ({ memberId: m.id, pct: 25 })), bills: [] };
}

const fc = (id, name, icon, keys, map = '') => ({ id, name, icon, keys, map, subs: [] });
export const defaultFamCats = () => [
  fc('mercado', 'Mercado', '🛒', 'mercado,supermercado,atacad,assai,carrefour,hortifruti,sacolao,acougue,padaria', 'alimentacao/supermercado,alimentacao/padaria'),
  fc('farmacia', 'Farmácia', '💊', 'farmacia,drogaria,drogasil,droga raia,pacheco,pague menos,ultrafarma', 'saude/farmacia'),
  fc('loja-online', 'Loja online', '📦', 'shopee,amazon,mercado livre,mercadolivre,aliexpress,shein,magalu,magazine luiza,americanas,temu,kabum', 'compras/compras-online'),
  fc('alimentacao', 'Alimentação', '🍽️', 'ifood,restaurante,lanchonete,pizzaria,burger,mcdonald,subway,cafe,sorveteria,rappi', 'alimentacao/'),
  fc('vestuario', 'Vestuário', '👕', 'renner,riachuelo,c&a,zara,marisa,hering,cea,calcado,centauro,netshoes', 'compras/roupas,compras/calcados,compras/acessorios'),
  fc('pet-shop', 'Pet shop', '🐾', 'pet shop,petshop,petz,cobasi,racao,veterinari', 'pets/'),
  fc('assinaturas', 'Assinaturas', '🔁', 'netflix,spotify,disney,hbo,max,prime video,youtube,apple,icloud,google one,deezer,globoplay,paramount', 'lazer/assinaturas'),
  fc('transporte', 'Transporte', '🚗', 'uber,99,posto,combustivel,shell,ipiranga,estacionamento,pedagio,sem parar,onibus,metro', 'transporte/'),
  fc('saude', 'Saúde', '🩺', 'clinica,hospital,consulta,dentista,laboratorio,exame,unimed,odonto,psicolog', 'saude/'),
  fc('educacao', 'Educação', '🎓', 'escola,colegio,faculdade,curso,udemy,alura,livraria,universidade,mensalidade', 'educacao/'),
  fc('contas-fixas', 'Contas fixas', '📌', '', ''),
  fc('outros', 'Outros', '🧩', '', ''),
];
