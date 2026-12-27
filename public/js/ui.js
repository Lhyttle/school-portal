// Shows today's date and opens the side menu on phones
const todayChip = document.getElementById('today');
if (todayChip) todayChip.textContent = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const sideMenu = document.getElementById('side'), menuButton = document.getElementById('menuBtn');
if (sideMenu && menuButton) menuButton.onclick = () => sideMenu.classList.toggle('open');
