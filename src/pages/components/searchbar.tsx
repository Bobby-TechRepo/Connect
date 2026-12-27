import type { Component } from "solid-js";
import Icon from "./icon";

interface SearchBarProps{
    name: string
    value: string
    onFilter: (filter: string)=> void
}

const SearchBar: Component<SearchBarProps> = (props) => {
    return (
        <div class="field-box searchbar">
            <Icon name="search" size={18} />
            <input id="search-input" type="search" value={props.value} onInput={(event)=> props.onFilter(event.currentTarget.value)} placeholder={`Filter ${props.name}`} aria-label={`Filter ${props.name}`} />
        </div>
    );
}

export default SearchBar;
