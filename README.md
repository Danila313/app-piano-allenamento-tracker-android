# Allenamenti

App personale per seguire il piano di allenamento e segnare carichi e ripetizioni dal telefono.
Sono file statici: nessun server, nessuna installazione, nessuna dipendenza.

- **Pubblicazione:** GitHub Pages (Settings > Pages > Deploy from a branch > `main`, cartella `/ (root)`).
- **Sul telefono:** apri l'indirizzo con Chrome, menu ⋮ > Aggiungi a schermata Home > Installa.
- **Dati:** gli allenamenti restano sul telefono, non finiscono in questo repository. Backup dalla pagina Piano.

## Aggiungere un piano

1. Crea `piani/<id>.json` con la stessa struttura di `piani/2027-8-settimane.json`.
2. Aggiungi `<id>` in `piani/elenco.json`.
3. Nell'app: Piano > Inizia un nuovo piano.

Usa lo stesso `id` per lo stesso esercizio in piani diversi: così lo storico e "Ultima volta" continuano.
Non cambiare né togliere un piano già usato: lo storico si appoggia a quel file.

`carico` può essere `kg`, `testo` (per gli elastici) o `nessuno` (corpo libero).

## Provarla sul computer

`python3 -m http.server`, poi http://localhost:8000
