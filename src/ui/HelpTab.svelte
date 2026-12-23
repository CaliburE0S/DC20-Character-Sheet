<script lang="ts">
  // Player help: how to use the sheet. Plain text only, no rules.
</script>

<div class="help">
  <h2>Your sheet</h2>
  <ul>
    <li>You have <b>one character</b>. It saves by itself as you type; there is no Save button.</li>
    <li><b>Main</b>: attributes, resources, conditions, saves, defenses and attacks. <b>Combat</b>: what you need on your turn, on one screen.</li>
    <li><b>Skills</b>, <b>Features</b> (abilities and notes), <b>Modifiers</b> (bonuses from items or effects), <b>Gear</b> (equipped armor and weapons, then your items).</li>
    <li><b>Build</b>: the character creator. Pick ancestry traits and a class; HP, Stamina and Mana then come from the class table, and it shows the Attribute, Skill, Trade and Ancestry points you have left. Click any feature, trait, talent, maneuver, spell or option to read its full text (with its rulebook page). Features that ask for a choice (like Monk Stances) show a checklist underneath. Use "Level up" to go up a level and see what you gain.</li>
    <li>Click any number to see how it's worked out. You can type an override there if your GM agrees.</li>
    <li><b>Items:</b> click an empty slot, type, press Enter. A new slot appears.</li>
    <li><b>Conditions:</b> pick from "Add condition…" or type your own. Stacking ones have − and +. Add a short note such as where it came from or how long it lasts. Each condition shows a one-line summary. Effects the sheet can handle apply by themselves: number changes (like Exhaustion), Speed 0, and ADV/DisADV preselected in Dice when you click a roll. Situational ones (like "against the source") are listed with the roll for you to judge. Untick "Apply condition effects automatically" to turn this off.</li>
    <li><b>HP:</b> type an amount, then press Damage or Heal. Temp HP is used up first.</li>
  </ul>

  <h2>Rolling</h2>
  <ul>
    <li>Choose <b>Normal</b>, <b>Adv</b> or <b>Dis</b> (up to ×3) in the bar at the top, then click 🎲 on a check, save, skill or attack.</li>
    <li>The <b>Dice</b> window opens with everything picked. <b>You press Roll there.</b></li>
    <li>With Adv only your best d20 counts; with Dis only your worst.</li>
    <li><b>Attacks:</b> after the roll, the result shows which defense your total beats for a Hit, Heavy hit and Brutal hit, and the damage for each. Your GM tells you if it hit.</li>
    <li>"hidden" rolls show the result only to you. The list icon in the Dice window shows the party's last 10 rolls.</li>
  </ul>

  <h2>Saving</h2>
  <ul>
    <li>The dot at the top: <span class="g">green</span> saved to the room, <span class="y">yellow</span> saving, <span class="r">red</span> saved in this browser only (offline, room full, or your sheet is too big). It catches up by itself.</li>
    <li>The small bar at the top right is your sheet's share of room space. Long notes and feature text use the most; if it turns red, shorten some text. Your edits are safe meanwhile.</li>
    <li>Your GM keeps automatic backups of every sheet. <b>Export JSON</b> (bottom of the sheet) makes your own backup file if you want one.</li>
  </ul>

  <h2>If something looks wrong</h2>
  <ul>
    <li><b>"Couldn't reach the DC20 Dice extension":</b> check that "Dice (DC20 sheet)" is added and turned on in this room, then reload.</li>
    <li><b>Sheet looks empty or old:</b> reload first, then tell your GM. Don't make a new character; the GM can restore yours.</li>
    <li><b>Two of you edited at once:</b> both edits are kept. If you changed the same thing, the later change wins.</li>
  </ul>

  <h2>Setup (once)</h2>
  <p class="muted small">Owlbear → Extensions → Add custom extension. Add both:<br />
    <code>https://calibure0s.github.io/DC20-Character-Sheet/manifest.json</code><br />
    <code>https://calibure0s.github.io/DC20-Character-Sheet/dice/manifest.json</code><br />
    Use "Dice (DC20 sheet)" instead of the regular Owlbear Dice.</p>

  <p class="muted small">The math follows the DC20 Core Rules Beta 0.11. The rulebook and your GM have the final word.</p>
</div>

<style>
  .help ul { margin: 4px 0 8px; padding-left: 18px; }
  .help li { margin: 4px 0; line-height: 1.4; font-size: 13px; }
  .help code { font-size: 10px; word-break: break-all; }
  .g { color: var(--good); } .y { color: var(--warn); } .r { color: var(--bad); }
  .small { font-size: 11px; }
</style>
