import './Header.scss'

type Tool = 'auto' | 'ebsa' | 'pspa' | 'spic'

interface NavItem {
  label: string
  href: string
  onClick?: () => void
}

interface HeaderProps {
  navMenu: NavItem[]
  activeTool?: Tool
}

function Header({ navMenu, activeTool }: HeaderProps) {
  return (
    <header className="header">
      <div className="header__content">
        <nav className="header__nav">
          <ul className="nav-menu">
            {navMenu.map((item, idx) => (
              <li key={idx} className="nav-menu__item">
                <a
                  href={item.href}
                  className={`nav-menu__link ${activeTool && item.label.toLowerCase() === activeTool ? 'nav-menu__link--active' : ''}`}
                  onClick={e => { e.preventDefault(); item.onClick?.() }}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  )
}

export default Header
