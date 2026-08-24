const app = document.getElementById('app');
const form = document.getElementById('form');
const message = document.getElementById('message');
const counter = document.getElementById('counter');
const status = document.getElementById('status');
const submit = document.getElementById('submit');

const post = (name, data = {}) => fetch(`https://${GetParentResourceName()}/${name}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=UTF-8' },
  body: JSON.stringify(data)
}).then((response) => response.json());

const close = () => post('close');
document.getElementById('close').addEventListener('click', close);
document.getElementById('backdrop').addEventListener('click', close);

message.addEventListener('input', () => {
  counter.textContent = `${message.value.length} / 1500`;
  status.textContent = '';
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const text = message.value.trim();
  if (text.length < 5) {
    status.textContent = 'Beskriv problemet med minst 5 tecken.';
    return;
  }
  submit.disabled = true;
  status.className = '';
  status.textContent = 'Skickar report...';
  const response = await post('submit', { message: text });
  if (!response.ok) {
    submit.disabled = false;
    status.textContent = response.error || 'Reporten kunde inte skickas.';
  }
});

window.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.action === 'open') {
    app.classList.remove('hidden');
    status.textContent = '';
    status.className = '';
    submit.disabled = false;
    setTimeout(() => message.focus(), 50);
  }
  if (data.action === 'close') {
    app.classList.add('hidden');
    message.value = '';
    counter.textContent = '0 / 1500';
  }
  if (data.action === 'result') {
    submit.disabled = false;
    status.className = data.success ? 'success' : '';
    status.textContent = data.message || (data.success ? 'Reporten är skickad.' : 'Något gick fel.');
    if (data.success) setTimeout(close, 1300);
  }
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' || event.key === 'F7') close();
});
