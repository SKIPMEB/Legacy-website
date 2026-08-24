# Legacy Dev-program

En enkel guide för utvecklare som ska ladda ner, ändra och pusha resurser till Gitea.

Använd helst `ldev`. Kommandot `legacy` kan också fungera, men `ldev` är säkrast om Windows har kvar en gammal `legacy` i PATH.

---

## 1. Installera första gången

1. Gå till portalen.
2. Öppna `Dev-installer`.
3. Begär ett paket.
4. Vänta tills paketet blir godkänt.
5. Ladda ner ZIP-filen.
6. Packa upp ZIP-filen.
7. Kör installeraren.
8. Välj var projektet ska ligga.

Efter installationen öppnar du en ny terminal.

Testa att allt fungerar:

```powershell
ldev doctor
```

`ldev doctor` visar också vilken version av dev-verktyget som är installerad.

---

## 2. Vanliga kommandon

### Se status

Visar vad som är ändrat lokalt.

```powershell
ldev status
```

### Ladda ner senaste från servern/Gitea

Kör detta innan du börjar ändra.

```powershell
ldev pull
```

### Lista scripts/resources

```powershell
ldev list
```

Sök efter ett script:

```powershell
ldev list police
```

### Visa var ett script ligger

```powershell
ldev path lb-phone
```

---

## 3. Pusha ändringar

### Pusha ett specifikt script

Exempel:

```powershell
ldev push lb-phone "Fixade telefonbugg"
```

Format:

```powershell
ldev push <scriptnamn> "vad du ändrade"
```

Exempel:

```powershell
ldev push melvin_drugs "Fixade config"
```

---

## 4. Pusha hela projektmappen

Använd detta när du vill pusha allt som har ändrats i projektet: nya filer, ändrade filer och borttagna filer.

Detta är enklast när ett script ska bort från servern.

```powershell
ldev push-all "Tar bort script och uppdaterar projektet"
```

Detta bryr sig inte om resource-map eller scriptnamn.

---

## 5. Pusha hela mappen du står i

Använd detta om scriptet ligger i en konstig mapp, till exempel `[Test]`, eller om `ldev push <namn>` inte hittar scriptet.

Gå först in i mappen du vill pusha:

```powershell
cd C:\Users\Benja\Desktop\Legacy\Legacy-Roleplay\resources\[Test]
```

Pusha sedan hela mappen:

```powershell
ldev push-here "Uppdaterade scripts i Test"
```

Detta pushar ändringar i den mappen du står i.

---

## 6. Ta bort ett script från servern

Enklaste sättet:

```powershell
ldev bort melvin_drugs
```

Detta tar bort mappen lokalt om den finns, skapar commit automatiskt och pushar till Gitea.

Vill du skriva egen commit-text:

```powershell
ldev bort melvin_drugs "Tar bort gammalt drugs-script"
```

Om du redan har tagit bort mappen manuellt:

```powershell
ldev bort melvin_drugs
```

Verktyget försöker då hitta borttagningen i Git och pusha den.

### Sätt 1: om scriptet finns i listan

1. Ta bort scriptmappen lokalt.

Exempel:

```powershell
rmdir /s /q melvin_drugs
```

2. Pusha borttagningen.

```powershell
ldev push melvin_drugs "Tar bort melvin_drugs"
```

Om scriptet redan är borta försöker kommandot stage:a borttagningen från aktuell mapp.

### Sätt 2: om scriptet ligger i en specialmapp

Om scriptet ligger i till exempel `resources\[Test]`, gå till mappen ovanför eller själva mappen och kör:

```powershell
ldev push-here "Tar bort script"
```

---

## 7. Bra arbetsflöde

Du kan köra kommandona från vilken mapp som helst inne i `resources`.
Verktyget hittar Git-projektroten automatiskt och pullar senaste från Gitea före varje kommando.
Om en gammal mapp har fel Gitea-remote skriver verktyget om `origin` till den personliga token-URL:en från installeraren.
Innan push rensar verktyget också säkra skräpfiler i mappen, till exempel `.DS_Store`, `Thumbs.db`, `desktop.ini`, `__MACOSX`, `.tmp`, `.bak` och `.log`.

Kör gärna detta innan du börjar om du vill se senaste:

```powershell
ldev pull
```

Ändra filer.

Kolla vad som ändrats:

```powershell
ldev status
```

Pusha:

```powershell
ldev push <scriptnamn> "Kort beskrivning"
```

Eller om du vill pusha aktuell mapp:

```powershell
ldev push-here "Kort beskrivning"
```

Eller om du vill pusha alla ändringar i hela projektet:

```powershell
ldev push-all "Kort beskrivning"
```

---

## 8. Om något inte fungerar

### `ldev` känns inte igen

Öppna en ny terminal.

Om det fortfarande inte fungerar, kör kommandot direkt:

```powershell
& "$env:USERPROFILE\legacy-cli\ldev.cmd" doctor
```

### `push-here` eller `push-all` finns inte

Då har du gammalt dev-program installerat.

Gör så här:

1. Gå till portalen.
2. Öppna `Dev-installer`.
3. Begär nytt paket.
4. Godkänn i Discord.
5. Ladda ner nya paketet.
6. Kör installeraren igen.

Den nya installeraren tar bort gammal `legacy-cli` innan den lägger in ny version.

### `Resource saknas`

Det betyder att `ldev push <scriptnamn>` inte hittar scriptet.

Kolla rätt namn:

```powershell
ldev list
```

Eller pusha mappen du står i:

```powershell
ldev push-here "Pusha aktuell mapp"
```

Eller pusha hela projektet:

```powershell
ldev push-all "Pusha hela projektet"
```

### `Ogiltigt resursnamn`

Det händer ofta om du försöker pusha en mapp som heter till exempel `[Test]`.

Använd då:

```powershell
ldev push-here "Pusha specialmapp"
```

### Git-konflikt

Kör:

```powershell
ldev pull
ldev status
```

Lös filerna som krockar och pusha igen.

---

## 9. Kommandolista

| Kommando | Vad det gör |
| --- | --- |
| `ldev doctor` | Kontrollerar installation, Git och projektmapp |
| `ldev pull` | Hämtar senaste från Gitea |
| `ldev status` | Visar lokala ändringar |
| `ldev list` | Visar alla scripts/resources |
| `ldev list <sökning>` | Söker efter script |
| `ldev path <script>` | Visar var scriptet ligger |
| `ldev push <script> "text"` | Pushar ett specifikt script |
| `ldev push-here "text"` | Pushar hela mappen du står i |
| `ldev push-all "text"` | Pushar hela projektmappen |
| `ldev clean` | Rensar onödiga skräpfiler i mappen du står i |
| `ldev clean <script>` | Rensar onödiga skräpfiler i ett script |
| `ldev bort <script>` | Tar bort script och pushar borttagningen |
| `ldev delete <script>` | Samma som `bort` |
| `ldev rm <script>` | Kort alias för delete |
| `ldev sync "text"` | Alias för push-all |

---

## Snabbexempel

```powershell
ldev pull
ldev status
ldev push lb-phone "Fixade buggen"
```

Ta bort script:

```powershell
ldev bort melvin_drugs
```

Pusha aktuell mapp:

```powershell
ldev push-here "Uppdaterade hela mappen"
```

Pusha hela projektet:

```powershell
ldev push-all "Pusha alla ändringar"
```
