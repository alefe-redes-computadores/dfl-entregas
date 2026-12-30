// A baixa em andamento nunca se apresenta como "desfazendo": só a ação de desfazer usa esse texto.
const assert = require('node:assert');
const fs = require('node:fs');
const src = fs.readFileSync(require('node:path').join(__dirname, '../app/entregas/details/page.tsx'), 'utf8');
assert.ok(src.includes("{isUndoing ? 'Desfazendo conclusão…' : isCompleting ? 'Salvando…' : 'Desfazer'}"), 'rótulo do botão depende da ação em andamento');
const action = src.slice(src.indexOf('const handleCompletionAction'));
const undo = action.slice(0, action.indexOf("if ((mode === 'pickup'"));
assert.ok(/setIsUndoing\(true\)[\s\S]*completed: false[\s\S]*setIsUndoing\(false\)/.test(undo), 'só o desfazer marca o estado');
assert.strictEqual(src.split('setIsUndoing(true)').length, 2);
// "A rota foi atualizada" na conferência só vale para mudança de fora, nunca para a gravação da própria saída.
const check = fs.readFileSync(require('node:path').join(__dirname, '../components/routes/RouteDepartureChecklist.tsx'), 'utf8');
assert.ok(/const draftStale=!busy&&submitMode===null&&!route\.started_at&&!route\.departure_time&&draftVersion\.current!==null/.test(check), 'aviso de rota atualizada ignora a própria gravação');
console.log('ok r19 completion label');
