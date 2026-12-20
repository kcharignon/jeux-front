import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'

import BoutonCopierCode from './BoutonCopierCode.vue'
import CodeSalle from './CodeSalle.vue'
import UiIllustration from './UiIllustration.vue'
import FondDecor from './FondDecor.vue'
import UiBouton from './UiBouton.vue'
import UiChamp from './UiChamp.vue'
import UiDialogue from './UiDialogue.vue'
import UiEtiquette from './UiEtiquette.vue'
import UiMessage from './UiMessage.vue'

describe('UiBouton', () => {
  it('est un bouton de type button par defaut et affiche son texte', () => {
    const bouton = mount(UiBouton, { slots: { default: 'Continuer' } })
    expect(bouton.get('button').attributes('type')).toBe('button')
    expect(bouton.text()).toBe('Continuer')
  })

  it("se desactive pendant le chargement : un double toucher ne declenche qu'un clic", async () => {
    // Given un bouton en chargement
    const bouton = mount(UiBouton, {
      props: { chargement: true, type: 'submit' },
      slots: { default: 'Un instant…' },
    })

    // When on touche
    await bouton.get('button').trigger('click')

    // Then il est desactive et annonce son occupation
    expect(bouton.get('button').attributes('disabled')).toBeDefined()
    expect(bouton.get('button').attributes('aria-busy')).toBe('true')
    expect(bouton.emitted('click')).toBeUndefined()
  })

  it('porte une classe differente selon la variante', () => {
    const secondaire = mount(UiBouton, { props: { variante: 'secondaire' } })
    const discret = mount(UiBouton, { props: { variante: 'discret' } })
    expect(secondaire.classes()).toContain('border-primaire')
    expect(discret.classes()).toContain('underline')
  })
})

describe('BoutonCopierCode', () => {
  it('se nomme « Copier le code », cache son icone et signale le toucher', async () => {
    const bouton = mount(BoutonCopierCode, { props: { copie: false } })
    expect(bouton.get('button').attributes('type')).toBe('button')
    expect(bouton.get('button').text()).toBe('Copier le code')
    expect(bouton.get('svg').attributes('aria-hidden')).toBe('true')
    expect(bouton.find('[data-icone="copier"]').exists()).toBe(true)
    await bouton.get('button').trigger('click')
    expect(bouton.emitted('copier')).toHaveLength(1)
  })

  it('montre une coche quand le code vient d’être copié, sans changer de nom', () => {
    const bouton = mount(BoutonCopierCode, { props: { copie: true } })
    expect(bouton.find('[data-icone="coche"]').exists()).toBe(true)
    expect(bouton.find('[data-icone="copier"]').exists()).toBe(false)
    expect(bouton.get('button').text()).toBe('Copier le code')
  })
})

describe('CodeSalle', () => {
  it('lit la salle lettre par lettre, garde le code visible et pose le slot hors du titre', () => {
    const code = mount(CodeSalle, {
      props: { code: 'K7M2QX' },
      slots: { default: '<i id="a-cote" />' },
    })
    expect(code.get('h1').text()).toBe('SalleK7M2QXK 7 M 2 Q X')
    expect(code.get('h1 [aria-hidden="true"]').text()).toBe('K7M2QX')
    expect(code.find('h1 #a-cote').exists()).toBe(false)
    expect(code.find('#a-cote').exists()).toBe(true)
  })
})

describe('UiChamp', () => {
  it("relie l'etiquette, l'aide et l'erreur au champ", () => {
    // Given un champ avec aide et erreur
    const champ = mount(UiChamp, {
      props: {
        etiquette: 'Ton pseudo',
        aide: 'De 2 à 20 caractères.',
        erreur: 'Ce pseudo ne convient pas.',
      },
      attrs: { maxlength: 40, autocomplete: 'off' },
    })

    // Then l'etiquette pointe sur le champ, qui est invalide et decrit par l'erreur puis l'aide
    const input = champ.get('input')
    expect(champ.get('label').attributes('for')).toBe(input.attributes('id'))
    expect(input.attributes('aria-invalid')).toBe('true')
    const decrit = input.attributes('aria-describedby')?.split(' ') ?? []
    expect(decrit).toHaveLength(2)
    expect(champ.get('[role="alert"]').text()).toBe('Ce pseudo ne convient pas.')
    // et les attributs passent a l'input, pas a la div
    expect(input.attributes('maxlength')).toBe('40')
    expect(champ.attributes('maxlength')).toBeUndefined()
  })

  it('met a jour son modele quand on tape', async () => {
    const champ = mount(UiChamp, {
      props: {
        etiquette: 'Ton pseudo',
        modelValue: '',
        'onUpdate:modelValue': (v: string) => champ.setProps({ modelValue: v }),
      },
    })
    await champ.get('input').setValue('Léa')
    expect(champ.props('modelValue')).toBe('Léa')
  })

  it("n'est pas invalide sans erreur", () => {
    const champ = mount(UiChamp, { props: { etiquette: 'Ton pseudo' } })
    expect(champ.get('input').attributes('aria-invalid')).toBeUndefined()
    expect(champ.get('input').attributes('aria-describedby')).toBeUndefined()
  })
})

describe('UiMessage', () => {
  it('affiche les trois phrases et annonce le message', () => {
    const message = mount(UiMessage, {
      props: {
        passe: 'La salle est déjà pleine.',
        sauf: 'Ton pseudo est gardé.',
        faire: 'Réessaie plus tard.',
      },
      slots: { default: '<button>Retour</button>' },
    })
    expect(message.attributes('role')).toBe('alert')
    expect(message.findAll('p').map((p) => p.text())).toEqual([
      'La salle est déjà pleine.',
      'Ton pseudo est gardé.',
      'Réessaie plus tard.',
    ])
    expect(message.find('button').exists()).toBe(true)
  })

  it('peut rester poli (status)', () => {
    const message = mount(UiMessage, {
      props: { passe: 'a', sauf: 'b', faire: 'c', role: 'status' },
    })
    expect(message.attributes('role')).toBe('status')
  })
})

describe('UiEtiquette', () => {
  it('rend son texte', () => {
    expect(mount(UiEtiquette, { slots: { default: 'Hôte' } }).text()).toBe('Hôte')
  })
})

describe('UiDialogue', () => {
  it("s'ouvre et se ferme avec la propriete `ouvert`", async () => {
    // Given une boite fermee
    const boite = mount(UiDialogue, {
      props: { ouvert: false, titre: 'Quitter la salle ?' },
      slots: { default: '<button>Rester</button>' },
    })
    expect(boite.get('dialog').attributes('open')).toBeUndefined()

    // When on l'ouvre puis la ferme
    await boite.setProps({ ouvert: true })
    expect(boite.get('dialog').attributes('open')).toBeDefined()
    await boite.setProps({ ouvert: false })

    // Then elle se referme
    expect(boite.get('dialog').attributes('open')).toBeUndefined()
  })

  it('demande a se fermer sur Echap et sur un toucher a cote', async () => {
    const boite = mount(UiDialogue, { props: { ouvert: true, titre: 'Quitter la salle ?' } })
    await boite.get('dialog').trigger('cancel')
    await boite.get('dialog').trigger('click')
    expect(boite.emitted('fermer')).toHaveLength(2)
  })

  it("s'ouvre des le montage quand `ouvert` est deja vrai", async () => {
    const boite = mount(UiDialogue, {
      props: { ouvert: true, titre: 'Quitter la salle ?' },
      attachTo: document.body,
    })
    await nextTick()
    expect(boite.get('dialog').attributes('open')).toBeDefined()
    boite.unmount()
  })
})

describe('UiIllustration', () => {
  it("charge la piece demandee a la demande et la cache aux lecteurs d'ecran", async () => {
    // Given un personnage
    const piece = mount(UiIllustration, { props: { nom: 'heros' } })

    // When la piece est chargee
    await vi.waitFor(() => expect(piece.find('svg').exists()).toBe(true))

    // Then un svg decoratif est rendu dans un cadre qui reserve la place
    expect(piece.attributes('aria-hidden')).toBe('true')
    expect(piece.find('svg').exists()).toBe(true)
    expect(piece.classes()).toContain('aspect-[280/220]')
  })

  it('reserve un cadre carre pour une icone', async () => {
    const piece = mount(UiIllustration, { props: { nom: 'pion' } })
    await vi.waitFor(() => expect(piece.find('svg').exists()).toBe(true))
    expect(piece.classes()).toContain('aspect-square')
    expect(piece.find('svg').exists()).toBe(true)
  })
})

describe('FondDecor', () => {
  it("est decoratif, ne capte aucun toucher et utilise l'opacite du theme", async () => {
    const fond = mount(FondDecor)
    expect(fond.attributes('aria-hidden')).toBe('true')
    expect(fond.classes()).toContain('pointer-events-none')
    expect(fond.classes().join(' ')).toContain('--scene-opacite')
    expect(fond.find('svg').exists()).toBe(true)
  })
})
