# Check a USDT (TRC-20) transfer before you sign it

**[Open the checker](https://tronergy.github.io/usdt-transfer-check/)**

Write the sender, the receiver and the amount. The page reads public TRON nodes and shows if the addresses are valid, if the sender holds enough USDT and TRX, how much energy this exact transfer needs, and what it burns.

It runs in your browser. It asks for no key, connects no wallet and cannot send anything. The nodes see the addresses that you check.

The same check for coding assistants, as a skill: `npx skills add Tronergy/agent-skills`. Source: https://github.com/Tronergy/agent-skills

Made by Tronergy, which sells TRON energy. If the transfer needs energy, the page shows our live price and a link to order. Other sellers have other prices.

It also warns if Tether has frozen the sender or the receiver: USDT sent to a frozen address is stuck.

To host your own copy, put these files on any static host. MIT licence for the code, SIL Open Font License for the fonts.
